/**
 * Study Asset Vault — Built-in 54-Asset Offline Starter Catalog.
 *
 * 2-Layer Architecture (Zero Labeling Errors):
 *   Layer 1: Clean unlabeled inline vector SVG illustration (renders with ink-on-paper blending)
 *   Layer 2: Structured JSON `labelMap` with normalized (x,y) anchor pins, (lx,ly) pill endpoints,
 *            pastel Mildliner pill colors, and verified scientific label text.
 *
 * Scales effortlessly to 500+ assets when combined with IndexedDB custom assets & imported JSON packs.
 */
import {renderStemDiagramToSvg} from './stemDiagramEngine';
import type {VaultAssetPin, VaultAssetRecord, VaultSubjectId} from '../types/document';

import {SLICER_VAULT_ASSETS} from '../data/slicerVaultCatalog';

export interface VaultTaxonomyGroup {
  id: VaultSubjectId | 'all';
  label: string;
  subCategories: string[];
}

export const VAULT_TAXONOMY: VaultTaxonomyGroup[] = [
  {id: 'all', label: 'All Assets', subCategories: ['All']},
  {
    id: 'biology',
    label: 'Biology & Medicine',
    subCategories: [
      'All',
      'Organs — Exterior',
      'Organs — Bisection / Cross-Section',
      'Combined Systems',
      'Cell & Organelles',
      'Biomolecules & Genetics',
      'Botany',
    ],
  },
  {
    id: 'physics',
    label: 'Physics',
    subCategories: ['All', 'Mechanics', 'Electromagnetism', 'Optics', 'Thermodynamics', 'Circuits'],
  },
  {
    id: 'chemistry',
    label: 'Chemistry',
    subCategories: ['All', 'Organic', 'Inorganic & Orbitals', 'Lab Glassware', 'Graphs'],
  },
  {
    id: 'cs-math',
    label: 'CS & Math',
    subCategories: ['All', 'Data Structures', 'ML & Stats', 'Coordinate Grids', 'Logic'],
  },
  {
    id: 'accents',
    label: 'Study Accents',
    subCategories: ['All', 'Hand-drawn Arrows', 'Curved Brackets', 'Sticky Tape', 'Banner Headers', 'Numbered Badges'],
  },
  {
    id: 'custom',
    label: 'My Saved Vault',
    subCategories: ['All', 'Imported', 'Custom Drawing'],
  },
];

const svgWrap = (inner: string, w = 400, h = 300) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" fill="none">${inner}</svg>`;

const pin = (
  id: string,
  label: string,
  x: number,
  y: number,
  lx: number,
  ly: number,
  color = '#FEF08A'
): VaultAssetPin => ({id, label, x, y, lx, ly, color});

const P = {
  yellow: '#FEF08A',
  mint: '#BBF7D0',
  pink: '#FBCFE8',
  sky: '#BAE6FD',
  lav: '#DDD6FE',
  peach: '#FED7AA',
};

export const BUILTIN_VAULT_ASSETS: VaultAssetRecord[] = [
  // ==========================================================================
  // BIOLOGY & MEDICINE (16 clean unlabeled SVGs + verified Layer 2 labelMaps)
  // ==========================================================================
  {
    id: 'bio-heart-bisection',
    title: 'Human Heart — Internal Bisection',
    subject: 'biology',
    subCategory: 'Organs — Bisection / Cross-Section',
    viewType: 'bisection',
    keywords: ['heart', 'cardiac', 'bisection', 'anatomy', 'circulation', 'chambers'],
    synonyms: ['heart cut', 'ventricle', 'atrium', 'aorta', 'vena cava', 'septum', 'cardiovascular'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <path d="M200 250 C140 220 112 162 126 112 C136 78 176 74 198 106 C220 74 264 78 274 112 C288 162 260 220 200 250 Z" fill="#FDE8EC" stroke="#1E293B" stroke-width="2.6"/>
      <path d="M180 96 L180 48 L210 48 L210 92" fill="#FEE2E2" stroke="#1E293B" stroke-width="2.2"/>
      <path d="M150 98 L142 58 L166 54 L174 96" fill="#DBEAFE" stroke="#1E293B" stroke-width="2.2"/>
      <path d="M226 102 C240 62 272 62 278 96" fill="#EDE9FE" stroke="#1E293B" stroke-width="2.2"/>
      <line x1="200" y1="106" x2="200" y2="246" stroke="#991B1B" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="126" y1="152" x2="274" y2="152" stroke="#1E293B" stroke-width="2" stroke-dasharray="4 3"/>
      <circle cx="164" cy="128" r="14" fill="#BFDBFE" fill-opacity="0.7" stroke="#1E3A8A" stroke-width="1.4"/>
      <circle cx="236" cy="128" r="14" fill="#FECACA" fill-opacity="0.7" stroke="#991B1B" stroke-width="1.4"/>
      <ellipse cx="166" cy="196" rx="22" ry="30" fill="#93C5FD" fill-opacity="0.55" stroke="#1E3A8A" stroke-width="1.4"/>
      <ellipse cx="234" cy="196" rx="22" ry="30" fill="#FCA5A5" fill-opacity="0.55" stroke="#991B1B" stroke-width="1.4"/>
    `),
    labelMap: [
      pin('h1', 'Aorta', 0.49, 0.22, 0.14, 0.14, P.pink),
      pin('h2', 'Right Atrium', 0.41, 0.42, 0.14, 0.36, P.sky),
      pin('h3', 'Right Ventricle', 0.41, 0.66, 0.14, 0.72, P.sky),
      pin('h4', 'Left Atrium', 0.59, 0.42, 0.86, 0.36, P.pink),
      pin('h5', 'Left Ventricle', 0.59, 0.66, 0.86, 0.72, P.pink),
      pin('h6', 'Septum', 0.50, 0.76, 0.50, 0.92, P.yellow),
    ],
    builtIn: true,
  },
  {
    id: 'bio-heart-exterior',
    title: 'Human Heart — Exterior View',
    subject: 'biology',
    subCategory: 'Organs — Exterior',
    viewType: 'exterior',
    keywords: ['heart', 'exterior', 'coronary', 'anatomy', 'organ'],
    synonyms: ['cardiac exterior', 'myocardium', 'great vessels', 'coronary artery'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <path d="M196 254 C128 218 110 156 130 108 C142 78 182 82 204 106 C228 84 268 88 276 124 C284 172 252 228 196 254 Z" fill="#FECDD3" stroke="#1E293B" stroke-width="2.6"/>
      <path d="M174 96 C174 52 226 48 232 94" fill="#FDA4AF" stroke="#1E293B" stroke-width="2.4"/>
      <path d="M148 106 L142 56 L162 56 L166 96" fill="#BFDBFE" stroke="#1E293B" stroke-width="2.2"/>
      <path d="M196 132 C208 164 190 194 204 228" stroke="#DC2626" stroke-width="2.2" fill="none"/>
      <path d="M202 158 C224 170 236 188 242 212" stroke="#2563EB" stroke-width="2" fill="none"/>
    `),
    labelMap: [
      pin('he1', 'Aortic Arch', 0.50, 0.20, 0.80, 0.16, P.pink),
      pin('he2', 'Vena Cava', 0.38, 0.24, 0.16, 0.18, P.sky),
      pin('he3', 'Coronary Artery', 0.51, 0.55, 0.82, 0.52, P.yellow),
      pin('he4', 'Apex', 0.49, 0.84, 0.20, 0.86, P.mint),
    ],
    builtIn: true,
  },
  {
    id: 'bio-brain-sagittal',
    title: 'Human Brain — Sagittal Cut',
    subject: 'biology',
    subCategory: 'Organs — Bisection / Cross-Section',
    viewType: 'bisection',
    keywords: ['brain', 'neuro', 'sagittal', 'cerebrum', 'cerebellum', 'stem'],
    synonyms: ['brain cut', 'cortex', 'brainstem', 'cns', 'nervous system'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <path d="M112 166 C98 118 128 66 196 64 C264 62 304 102 296 154 C290 190 256 198 228 190 C216 206 184 208 164 196 C138 198 118 186 112 166 Z" fill="#FCE7F3" stroke="#1E293B" stroke-width="2.6"/>
      <path d="M150 112 C176 92 224 94 252 118" stroke="#9D174D" stroke-width="1.8" fill="none"/>
      <path d="M140 144 C172 126 226 128 264 152" stroke="#9D174D" stroke-width="1.8" fill="none"/>
      <path d="M236 188 C264 188 282 212 268 232 C252 246 222 238 220 212 Z" fill="#DDD6FE" stroke="#1E293B" stroke-width="2.2"/>
      <path d="M204 196 L196 254 L220 254 L226 204 Z" fill="#E2E8F0" stroke="#1E293B" stroke-width="2.2"/>
    `),
    labelMap: [
      pin('br1', 'Cerebrum', 0.48, 0.34, 0.16, 0.16, P.pink),
      pin('br2', 'Corpus Callosum', 0.50, 0.48, 0.84, 0.24, P.yellow),
      pin('br3', 'Cerebellum', 0.62, 0.72, 0.85, 0.72, P.lav),
      pin('br4', 'Brainstem', 0.52, 0.80, 0.20, 0.82, P.sky),
    ],
    builtIn: true,
  },
  {
    id: 'bio-kidney-cross',
    title: 'Kidney — Cross-Section',
    subject: 'biology',
    subCategory: 'Organs — Bisection / Cross-Section',
    viewType: 'bisection',
    keywords: ['kidney', 'nephron', 'renal', 'cortex', 'medulla', 'ureter'],
    synonyms: ['excretory', 'urine', 'kidney cut', 'renal pelvis'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <path d="M210 56 C272 56 292 110 282 156 C272 206 256 248 206 246 C158 244 152 198 176 172 C192 154 186 130 168 118 C144 96 158 56 210 56 Z" fill="#FEE2E2" stroke="#1E293B" stroke-width="2.6"/>
      <path d="M206 86 C248 86 260 124 252 154 C244 186 234 218 206 216 C188 216 184 188 198 170 C212 152 208 134 194 122 C182 110 184 86 206 86 Z" fill="#FCA5A5" stroke="#991B1B" stroke-width="1.8"/>
      <path d="M180 148 L120 148 L112 254" stroke="#F59E0B" stroke-width="9" stroke-linecap="round" fill="none"/>
      <path d="M180 148 L120 148 L112 254" stroke="#FEF3C7" stroke-width="5" stroke-linecap="round" fill="none"/>
    `),
    labelMap: [
      pin('k1', 'Renal Cortex', 0.68, 0.36, 0.86, 0.24, P.pink),
      pin('k2', 'Medulla', 0.58, 0.54, 0.86, 0.56, P.peach),
      pin('k3', 'Renal Pelvis', 0.48, 0.50, 0.16, 0.34, P.yellow),
      pin('k4', 'Ureter', 0.29, 0.72, 0.16, 0.78, P.mint),
    ],
    builtIn: true,
  },
  {
    id: 'bio-lungs-alveoli',
    title: 'Lungs & Trachea',
    subject: 'biology',
    subCategory: 'Combined Systems',
    viewType: 'system',
    keywords: ['lungs', 'respiratory', 'trachea', 'bronchi', 'alveoli', 'breathing'],
    synonyms: ['pulmonary', 'gas exchange', 'airway', 'oxygen'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <rect x="188" y="42" width="24" height="86" rx="4" fill="#E0F2FE" stroke="#1E293B" stroke-width="2.2"/>
      <line x1="188" y1="62" x2="212" y2="62" stroke="#1E293B" stroke-width="1.4"/>
      <line x1="188" y1="80" x2="212" y2="80" stroke="#1E293B" stroke-width="1.4"/>
      <line x1="188" y1="98" x2="212" y2="98" stroke="#1E293B" stroke-width="1.4"/>
      <path d="M188 122 C132 106 96 154 102 222 C106 250 164 252 178 214 L188 122 Z" fill="#FCE7F3" stroke="#1E293B" stroke-width="2.4"/>
      <path d="M212 122 C268 106 304 154 298 222 C294 250 236 252 222 214 L212 122 Z" fill="#FCE7F3" stroke="#1E293B" stroke-width="2.4"/>
      <path d="M196 122 L152 162 M152 162 L134 190 M152 162 L162 204 M204 122 L248 162 M248 162 L266 190 M248 162 L238 204" stroke="#0284C7" stroke-width="2" stroke-linecap="round"/>
    `),
    labelMap: [
      pin('lu1', 'Trachea', 0.50, 0.25, 0.80, 0.16, P.sky),
      pin('lu2', 'Bronchi', 0.42, 0.50, 0.14, 0.26, P.yellow),
      pin('lu3', 'Right Lung', 0.34, 0.68, 0.14, 0.72, P.pink),
      pin('lu4', 'Left Lung', 0.66, 0.68, 0.86, 0.72, P.pink),
    ],
    builtIn: true,
  },
  {
    id: 'bio-eye-cross',
    title: 'Human Eye — Cross-Section',
    subject: 'biology',
    subCategory: 'Organs — Bisection / Cross-Section',
    viewType: 'bisection',
    keywords: ['eye', 'retina', 'cornea', 'lens', 'iris', 'optic nerve'],
    synonyms: ['vision', 'eye cut', 'pupil', 'fovea', 'sclera'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <circle cx="204" cy="150" r="82" fill="#F8FAFC" stroke="#1E293B" stroke-width="2.8"/>
      <path d="M126 122 C96 138 96 162 126 178" fill="#E0F2FE" stroke="#0284C7" stroke-width="2.4"/>
      <ellipse cx="148" cy="150" rx="12" ry="26" fill="#BAE6FD" stroke="#1D4ED8" stroke-width="2"/>
      <line x1="132" y1="106" x2="132" y2="126" stroke="#15803D" stroke-width="5" stroke-linecap="round"/>
      <line x1="132" y1="174" x2="132" y2="194" stroke="#15803D" stroke-width="5" stroke-linecap="round"/>
      <path d="M222 76 A 76 76 0 0 1 222 224" fill="none" stroke="#F59E0B" stroke-width="4"/>
      <path d="M286 142 L342 134 M286 158 L342 166" stroke="#1E293B" stroke-width="2.4"/>
    `),
    labelMap: [
      pin('ey1', 'Cornea', 0.27, 0.50, 0.12, 0.22, P.sky),
      pin('ey2', 'Iris', 0.33, 0.38, 0.16, 0.80, P.mint),
      pin('ey3', 'Lens', 0.37, 0.50, 0.38, 0.14, P.lav),
      pin('ey4', 'Retina', 0.69, 0.36, 0.82, 0.18, P.yellow),
      pin('ey5', 'Optic Nerve', 0.82, 0.50, 0.86, 0.78, P.peach),
    ],
    builtIn: true,
  },
  {
    id: 'bio-animal-cell',
    title: 'Animal Cell — Organelles',
    subject: 'biology',
    subCategory: 'Cell & Organelles',
    viewType: 'bisection',
    keywords: ['cell', 'animal cell', 'nucleus', 'mitochondria', 'ribosome', 'golgi'],
    synonyms: ['eukaryotic', 'organelle', 'cytoplasm', 'plasma membrane', 'er'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <ellipse cx="200" cy="150" rx="122" ry="90" fill="#FEF9C3" fill-opacity="0.6" stroke="#1E293B" stroke-width="2.8"/>
      <circle cx="192" cy="144" r="34" fill="#DDD6FE" stroke="#6D28D9" stroke-width="2.2"/>
      <circle cx="192" cy="144" r="12" fill="#7C3AED"/>
      <ellipse cx="266" cy="126" rx="22" ry="12" transform="rotate(24 266 126)" fill="#FED7AA" stroke="#C2410C" stroke-width="1.8"/>
      <path d="M120 132 Q138 118 148 138 T130 162" stroke="#0284C7" stroke-width="3" fill="none"/>
      <path d="M234 186 Q254 176 268 190 M228 196 Q248 188 262 200" stroke="#EC4899" stroke-width="2.6" fill="none"/>
      <circle cx="144" cy="192" r="8" fill="#BBF7D0" stroke="#15803D" stroke-width="1.5"/>
    `),
    labelMap: [
      pin('ac1', 'Nucleus', 0.48, 0.48, 0.16, 0.16, P.lav),
      pin('ac2', 'Mitochondrion', 0.67, 0.42, 0.86, 0.22, P.peach),
      pin('ac3', 'Golgi Apparatus', 0.63, 0.64, 0.84, 0.78, P.pink),
      pin('ac4', 'Lysosome', 0.36, 0.64, 0.16, 0.80, P.mint),
      pin('ac5', 'Membrane', 0.78, 0.56, 0.50, 0.92, P.yellow),
    ],
    builtIn: true,
  },
  {
    id: 'bio-plant-cell',
    title: 'Plant Cell — Structure',
    subject: 'biology',
    subCategory: 'Cell & Organelles',
    viewType: 'bisection',
    keywords: ['plant cell', 'chloroplast', 'vacuole', 'cell wall', 'nucleus'],
    synonyms: ['botany cell', 'cellulose', 'plastid', 'central vacuole'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <rect x="78" y="58" width="244" height="184" rx="22" fill="#DCFCE7" stroke="#166534" stroke-width="5"/>
      <rect x="88" y="68" width="224" height="164" rx="16" fill="#F0FDF4" stroke="#15803D" stroke-width="1.8"/>
      <path d="M168 96 C236 90 278 124 274 174 C270 206 206 214 166 198 C144 188 142 104 168 96 Z" fill="#BAE6FD" fill-opacity="0.7" stroke="#0284C7" stroke-width="2"/>
      <circle cx="122" cy="116" r="24" fill="#DDD6FE" stroke="#6D28D9" stroke-width="2"/>
      <ellipse cx="124" cy="196" rx="18" ry="10" fill="#22C55E" stroke="#14532D" stroke-width="1.6"/>
      <ellipse cx="280" cy="100" rx="16" ry="9" fill="#22C55E" stroke="#14532D" stroke-width="1.6"/>
    `),
    labelMap: [
      pin('pc1', 'Cell Wall', 0.20, 0.40, 0.10, 0.14, P.mint),
      pin('pc2', 'Nucleus', 0.30, 0.38, 0.14, 0.62, P.lav),
      pin('pc3', 'Large Vacuole', 0.54, 0.52, 0.86, 0.54, P.sky),
      pin('pc4', 'Chloroplast', 0.31, 0.65, 0.28, 0.90, P.mint),
    ],
    builtIn: true,
  },
  {
    id: 'bio-mitochondria',
    title: 'Mitochondrion — Internal',
    subject: 'biology',
    subCategory: 'Cell & Organelles',
    viewType: 'bisection',
    keywords: ['mitochondria', 'atp', 'cristae', 'matrix', 'powerhouse'],
    synonyms: ['mitochondrion', 'cellular respiration', 'krebs', 'inner membrane'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <ellipse cx="200" cy="150" rx="126" ry="66" fill="#FED7AA" stroke="#9A3412" stroke-width="3"/>
      <path d="M98 150 C98 118 124 106 138 128 C148 144 156 178 168 150 C178 124 188 106 200 132 C210 156 220 182 234 150 C246 122 260 108 274 134 C284 152 296 156 302 150" fill="none" stroke="#9A3412" stroke-width="3.2" stroke-linecap="round"/>
      <ellipse cx="200" cy="150" rx="110" ry="50" fill="none" stroke="#C2410C" stroke-width="1.6" stroke-dasharray="4 3"/>
    `),
    labelMap: [
      pin('mt1', 'Outer Membrane', 0.38, 0.29, 0.20, 0.14, P.peach),
      pin('mt2', 'Cristae', 0.50, 0.44, 0.78, 0.16, P.yellow),
      pin('mt3', 'Matrix', 0.58, 0.58, 0.78, 0.84, P.pink),
    ],
    builtIn: true,
  },
  {
    id: 'bio-dna-helix',
    title: 'DNA Double Helix',
    subject: 'biology',
    subCategory: 'Biomolecules & Genetics',
    viewType: 'schematic',
    keywords: ['dna', 'genetics', 'helix', 'nucleotide', 'base pair'],
    synonyms: ['double helix', 'a-t', 'g-c', 'backbone', 'chromosome'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const y = 44 + i * 30;
        const dx = Math.sin(i * 0.9) * 52;
        return `<line x1="${200 - dx}" y1="${y}" x2="${200 + dx}" y2="${y}" stroke="${i % 2 === 0 ? '#10B981' : '#F59E0B'}" stroke-width="4" stroke-linecap="round"/>`;
      }).join('')}
      <path d="M200 32 C264 78 136 122 200 168 C264 214 136 250 200 274" stroke="#1D4ED8" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path d="M200 32 C136 78 264 122 200 168 C136 214 264 250 200 274" stroke="#DC2626" stroke-width="5" fill="none" stroke-linecap="round"/>
    `),
    labelMap: [
      pin('d1', 'Sugar-Phosphate', 0.62, 0.28, 0.84, 0.20, P.sky),
      pin('d2', 'Base Pairs (A–T)', 0.50, 0.45, 0.16, 0.44, P.mint),
      pin('d3', 'G–C Pair', 0.50, 0.65, 0.84, 0.72, P.yellow),
    ],
    builtIn: true,
  },
  {
    id: 'bio-neuron',
    title: 'Multipolar Neuron',
    subject: 'biology',
    subCategory: 'Cell & Organelles',
    viewType: 'schematic',
    keywords: ['neuron', 'axon', 'dendrite', 'myelin', 'synapse', 'nerve'],
    synonyms: ['nerve cell', 'soma', 'axon terminal', 'schwann'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <circle cx="102" cy="150" r="28" fill="#DDD6FE" stroke="#5B21B6" stroke-width="2.4"/>
      <circle cx="102" cy="150" r="10" fill="#5B21B6"/>
      <path d="M84 128 L52 100 M78 148 L40 148 M84 172 L52 202 M100 122 L88 84 M102 178 L92 214" stroke="#5B21B6" stroke-width="2.4" stroke-linecap="round"/>
      <line x1="130" y1="150" x2="316" y2="150" stroke="#1E293B" stroke-width="3.2"/>
      <rect x="148" y="138" width="38" height="24" rx="10" fill="#FEF08A" stroke="#CA8A04" stroke-width="1.8"/>
      <rect x="196" y="138" width="38" height="24" rx="10" fill="#FEF08A" stroke="#CA8A04" stroke-width="1.8"/>
      <rect x="244" y="138" width="38" height="24" rx="10" fill="#FEF08A" stroke="#CA8A04" stroke-width="1.8"/>
      <path d="M316 150 L350 122 M316 150 L356 150 M316 150 L348 180" stroke="#1E293B" stroke-width="2.4" stroke-linecap="round"/>
    `),
    labelMap: [
      pin('n1', 'Dendrites', 0.14, 0.34, 0.16, 0.16, P.lav),
      pin('n2', 'Cell Body (Soma)', 0.25, 0.50, 0.22, 0.84, P.pink),
      pin('n3', 'Myelin Sheath', 0.54, 0.46, 0.54, 0.18, P.yellow),
      pin('n4', 'Axon Terminals', 0.86, 0.50, 0.84, 0.80, P.sky),
    ],
    builtIn: true,
  },
  {
    id: 'bio-leaf-cross',
    title: 'Leaf — Cross-Section',
    subject: 'biology',
    subCategory: 'Botany',
    viewType: 'bisection',
    keywords: ['leaf', 'stomata', 'mesophyll', 'xylem', 'phloem', 'botany'],
    synonyms: ['photosynthesis', 'cuticle', 'palisade', 'guard cells'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <rect x="52" y="74" width="296" height="16" fill="#FEF08A" stroke="#A16207" stroke-width="1.5"/>
      <rect x="52" y="90" width="296" height="32" fill="#DCFCE7" stroke="#166534" stroke-width="1.8"/>
      ${[0,1,2,3,4,5,6,7,8].map(i => `<rect x="${60 + i * 31}" y="124" width="24" height="44" rx="8" fill="#86EFAC" stroke="#15803D" stroke-width="1.5"/>`).join('')}
      <rect x="52" y="170" width="296" height="42" fill="#ECFCCB" stroke="#4D7C0F" stroke-width="1.5"/>
      <rect x="52" y="212" width="118" height="22" fill="#DCFCE7" stroke="#166534" stroke-width="1.8"/>
      <rect x="210" y="212" width="138" height="22" fill="#DCFCE7" stroke="#166534" stroke-width="1.8"/>
      <ellipse cx="190" cy="222" rx="18" ry="8" fill="#FFFFFF" stroke="#166534" stroke-width="2"/>
    `),
    labelMap: [
      pin('lf1', 'Waxy Cuticle', 0.24, 0.27, 0.18, 0.12, P.yellow),
      pin('lf2', 'Palisade Mesophyll', 0.62, 0.48, 0.84, 0.14, P.mint),
      pin('lf3', 'Spongy Layer', 0.34, 0.64, 0.16, 0.88, P.mint),
      pin('lf4', 'Stomata', 0.47, 0.75, 0.76, 0.88, P.sky),
    ],
    builtIn: true,
  },
  {
    id: 'bio-flower-anatomy',
    title: 'Flower — Reproductive Parts',
    subject: 'biology',
    subCategory: 'Botany',
    viewType: 'bisection',
    keywords: ['flower', 'petal', 'stamen', 'carpel', 'ovary', 'pollination'],
    synonyms: ['anther', 'stigma', 'pistil', 'sepal', 'angiosperm'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <path d="M168 184 C118 144 104 92 146 80 C172 72 190 106 200 132 C210 106 228 72 254 80 C296 92 282 144 232 184 Z" fill="#FBCFE8" stroke="#9D174D" stroke-width="2.2"/>
      <ellipse cx="200" cy="186" rx="22" ry="30" fill="#BBF7D0" stroke="#166534" stroke-width="2.2"/>
      <rect x="195" y="106" width="10" height="58" fill="#86EFAC" stroke="#166534" stroke-width="1.8"/>
      <ellipse cx="200" cy="100" rx="14" ry="8" fill="#F59E0B" stroke="#92400E" stroke-width="1.8"/>
      <path d="M180 184 L158 118 M220 184 L242 118" stroke="#1E293B" stroke-width="2"/>
      <ellipse cx="158" cy="112" rx="8" ry="12" fill="#FEF08A" stroke="#A16207" stroke-width="1.6"/>
      <ellipse cx="242" cy="112" rx="8" ry="12" fill="#FEF08A" stroke="#A16207" stroke-width="1.6"/>
      <line x1="200" y1="216" x2="200" y2="262" stroke="#15803D" stroke-width="5"/>
    `),
    labelMap: [
      pin('fl1', 'Stigma', 0.50, 0.33, 0.50, 0.12, P.yellow),
      pin('fl2', 'Anther (Stamen)', 0.61, 0.37, 0.86, 0.28, P.peach),
      pin('fl3', 'Petal', 0.32, 0.42, 0.14, 0.34, P.pink),
      pin('fl4', 'Ovary', 0.50, 0.62, 0.82, 0.72, P.mint),
    ],
    builtIn: true,
  },
  {
    id: 'bio-digestive',
    title: 'Digestive Tract Overview',
    subject: 'biology',
    subCategory: 'Combined Systems',
    viewType: 'system',
    keywords: ['digestive', 'stomach', 'intestine', 'liver', 'esophagus'],
    synonyms: ['gut', 'gi tract', 'digestion', 'colon'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <rect x="192" y="34" width="16" height="68" rx="4" fill="#FED7AA" stroke="#1E293B" stroke-width="2"/>
      <path d="M192 98 C154 96 144 134 166 154 C194 178 232 162 228 134 C224 114 212 104 208 98" fill="#FBCFE8" stroke="#1E293B" stroke-width="2.4"/>
      <path d="M148 164 L252 164 L252 246 L148 246 Z" rx="16" fill="none" stroke="#D97706" stroke-width="14" stroke-linejoin="round"/>
      <path d="M170 184 C194 176 218 192 184 208 C164 218 228 226 226 210" fill="none" stroke="#EC4899" stroke-width="7" stroke-linecap="round"/>
    `),
    labelMap: [
      pin('dg1', 'Esophagus', 0.50, 0.22, 0.80, 0.16, P.peach),
      pin('dg2', 'Stomach', 0.46, 0.46, 0.14, 0.38, P.pink),
      pin('dg3', 'Small Intestine', 0.50, 0.68, 0.84, 0.66, P.pink),
      pin('dg4', 'Large Intestine', 0.37, 0.72, 0.14, 0.78, P.yellow),
    ],
    builtIn: true,
  },
  {
    id: 'bio-chloroplast',
    title: 'Chloroplast — Thylakoids',
    subject: 'biology',
    subCategory: 'Cell & Organelles',
    viewType: 'bisection',
    keywords: ['chloroplast', 'grana', 'thylakoid', 'stroma', 'photosynthesis'],
    synonyms: ['chlorophyll', 'light reaction', 'calvin cycle', 'plastid'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <ellipse cx="200" cy="150" rx="128" ry="70" fill="#BBF7D0" stroke="#14532D" stroke-width="3"/>
      <ellipse cx="200" cy="150" rx="112" ry="54" fill="#DCFCE7" stroke="#16A34A" stroke-width="1.6"/>
      ${[126, 200, 272].map(x => [0,1,2,3].map(j => `<rect x="${x - 24}" y="${168 - j * 14}" width="48" height="10" rx="5" fill="#15803D" stroke="#052E16" stroke-width="1"/>`).join('')).join('')}
      <line x1="150" y1="154" x2="176" y2="154" stroke="#166534" stroke-width="3"/>
      <line x1="224" y1="140" x2="248" y2="140" stroke="#166534" stroke-width="3"/>
    `),
    labelMap: [
      pin('ch1', 'Grana Stack', 0.50, 0.48, 0.50, 0.14, P.mint),
      pin('ch2', 'Stroma', 0.38, 0.62, 0.14, 0.84, P.yellow),
      pin('ch3', 'Thylakoid', 0.68, 0.52, 0.86, 0.84, P.sky),
    ],
    builtIn: true,
  },
  {
    id: 'bio-liver',
    title: 'Liver & Gallbladder',
    subject: 'biology',
    subCategory: 'Organs — Exterior',
    viewType: 'exterior',
    keywords: ['liver', 'gallbladder', 'bile', 'hepatic', 'organ'],
    synonyms: ['lobe', 'bile duct', 'metabolic'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <path d="M98 118 C148 76 264 78 292 124 C308 152 260 202 206 184 C166 172 132 192 104 166 C88 152 84 130 98 118 Z" fill="#FECACA" stroke="#7F1D1D" stroke-width="2.6"/>
      <line x1="208" y1="88" x2="196" y2="180" stroke="#7F1D1D" stroke-width="2"/>
      <ellipse cx="186" cy="202" rx="18" ry="12" fill="#BBF7D0" stroke="#14532D" stroke-width="2"/>
      <path d="M186 214 L186 248" stroke="#15803D" stroke-width="4" stroke-linecap="round"/>
    `),
    labelMap: [
      pin('lv1', 'Right Lobe', 0.34, 0.44, 0.14, 0.18, P.pink),
      pin('lv2', 'Left Lobe', 0.64, 0.42, 0.84, 0.18, P.pink),
      pin('lv3', 'Gallbladder', 0.47, 0.67, 0.80, 0.78, P.mint),
      pin('lv4', 'Bile Duct', 0.47, 0.80, 0.18, 0.82, P.yellow),
    ],
    builtIn: true,
  },

  // ==========================================================================
  // PHYSICS (10 clean unlabeled/parametric SVGs + verified Layer 2 labelMaps)
  // ==========================================================================
  {
    id: 'phy-pulley-incline',
    title: 'Pulley-Rope-Block System',
    subject: 'physics',
    subCategory: 'Mechanics',
    viewType: 'schematic',
    keywords: ['pulley', 'block', 'tension', 'incline', 'friction', 'atwood'],
    synonyms: ['atwood', 'tension', 'newton', 'free body diagram', 'fbd', 'slope'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'pulley',
      category: 'physics',
      pulleyType: 'incline',
      mass1Kg: 4,
      mass2Kg: 6,
      inclineDeg: 30,
      showVectors: {tension: true, weight: true, components: true, normal: true, friction: true},
    }),
    labelMap: [
      pin('p1', 'Tension (T)', 0.49, 0.44, 0.34, 0.14, P.mint),
      pin('p2', 'Normal (N)', 0.39, 0.46, 0.18, 0.24, P.lav),
      pin('p3', 'Pulley', 0.61, 0.31, 0.84, 0.18, P.yellow),
    ],
    builtIn: true,
  },
  {
    id: 'phy-atwood',
    title: 'Atwood Machine Pulley',
    subject: 'physics',
    subCategory: 'Mechanics',
    viewType: 'schematic',
    keywords: ['atwood', 'pulley', 'mass', 'gravity', 'acceleration'],
    synonyms: ['tension', 'rope', 'two blocks', 'mechanics'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'pulley',
      category: 'physics',
      pulleyType: 'atwood',
      mass1Kg: 3,
      mass2Kg: 5,
      showVectors: {tension: true, weight: true},
    }),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'phy-pendulum',
    title: 'Simple Pendulum Motion',
    subject: 'physics',
    subCategory: 'Mechanics',
    viewType: 'schematic',
    keywords: ['pendulum', 'shm', 'oscillation', 'period', 'gravity'],
    synonyms: ['harmonic', 'bob', 'angle', 'restoring force'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <line x1="120" y1="44" x2="280" y2="44" stroke="#1E293B" stroke-width="3.5"/>
      <line x1="200" y1="44" x2="200" y2="232" stroke="#94A3B8" stroke-width="1.5" stroke-dasharray="5 4"/>
      <line x1="200" y1="44" x2="274" y2="206" stroke="#1E293B" stroke-width="2.4"/>
      <circle cx="274" cy="206" r="18" fill="#BFDBFE" stroke="#1D4ED8" stroke-width="2.2"/>
      <path d="M200 108 A 64 64 0 0 0 227 102" fill="none" stroke="#D93025" stroke-width="2"/>
    `),
    labelMap: [
      pin('pd1', 'Pivot', 0.50, 0.15, 0.80, 0.14, P.yellow),
      pin('pd2', 'Angle θ', 0.54, 0.34, 0.24, 0.34, P.pink),
      pin('pd3', 'Bob (m)', 0.68, 0.69, 0.86, 0.72, P.sky),
    ],
    builtIn: true,
  },
  {
    id: 'phy-projectile',
    title: 'Projectile Trajectory',
    subject: 'physics',
    subCategory: 'Mechanics',
    viewType: 'graph',
    keywords: ['projectile', 'parabola', 'velocity', 'range', 'height'],
    synonyms: ['kinematics', 'launch angle', 'motion in 2d'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <line x1="48" y1="242" x2="358" y2="242" stroke="#1E293B" stroke-width="2.4"/>
      <line x1="48" y1="242" x2="48" y2="48" stroke="#1E293B" stroke-width="2.4"/>
      <path d="M52 240 Q 200 18 344 240" fill="none" stroke="#2563EB" stroke-width="3"/>
      <line x1="200" y1="129" x2="200" y2="242" stroke="#10B981" stroke-width="1.8" stroke-dasharray="4 3"/>
      <line x1="52" y1="240" x2="112" y2="152" stroke="#DC2626" stroke-width="2.4"/>
    `),
    labelMap: [
      pin('pr1', 'Initial v₀', 0.22, 0.64, 0.18, 0.36, P.pink),
      pin('pr2', 'Max Height (H)', 0.50, 0.42, 0.50, 0.16, P.mint),
      pin('pr3', 'Range (R)', 0.86, 0.81, 0.84, 0.56, P.sky),
    ],
    builtIn: true,
  },
  {
    id: 'phy-mag-compass',
    title: 'Magnetic Dipole in B-Field',
    subject: 'physics',
    subCategory: 'Electromagnetism',
    viewType: 'schematic',
    keywords: ['magnet', 'compass', 'dipole', 'torque', 'magnetic field'],
    synonyms: ['b-field', 'north pole', 'south pole', 'gauss'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'magnetic-compass',
      category: 'physics',
      compassAngleDeg: 36,
      showTorque: true,
    }),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'phy-bh-loop',
    title: 'B–H Hysteresis Loop',
    subject: 'physics',
    subCategory: 'Electromagnetism',
    viewType: 'graph',
    keywords: ['hysteresis', 'bh curve', 'retentivity', 'coercivity', 'ferromagnetic'],
    synonyms: ['saturation', 'magnetization', 'domains'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'bh-hysteresis',
      category: 'physics',
      bhRetentivity: 62,
      bhCoercivity: 42,
      showDomains: true,
    }),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'phy-rlc-circuit',
    title: 'Series RLC Circuit',
    subject: 'physics',
    subCategory: 'Circuits',
    viewType: 'schematic',
    keywords: ['rlc', 'circuit', 'resistor', 'inductor', 'capacitor', 'impedance'],
    synonyms: ['ac circuit', 'ohm', 'voltage', 'resonance'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'circuit',
      category: 'physics',
      circuitPreset: 'rlc-series',
      circuitSourceType: 'ac',
    }),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'phy-wheatstone',
    title: 'Wheatstone Bridge',
    subject: 'physics',
    subCategory: 'Circuits',
    viewType: 'schematic',
    keywords: ['wheatstone', 'bridge', 'galvanometer', 'resistor', 'balanced'],
    synonyms: ['kirchhoff', 'resistance', 'circuit'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'circuit',
      category: 'physics',
      circuitPreset: 'wheatstone',
    }),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'phy-ray-lens',
    title: 'Convex Lens Ray Optics',
    subject: 'physics',
    subCategory: 'Optics',
    viewType: 'schematic',
    keywords: ['optics', 'lens', 'convex', 'focal', 'ray diagram', 'image'],
    synonyms: ['refraction', 'principal ray', 'real image'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'ray-optics',
      category: 'physics',
      opticsElement: 'convex-lens',
      objectDistance: 150,
      focalLength: 65,
    }),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'phy-carnot-pv',
    title: 'Carnot Cycle P–V Diagram',
    subject: 'physics',
    subCategory: 'Thermodynamics',
    viewType: 'graph',
    keywords: ['carnot', 'thermodynamics', 'pv diagram', 'isothermal', 'adiabatic'],
    synonyms: ['heat engine', 'entropy', 'cycle', 'efficiency'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <line x1="56" y1="248" x2="352" y2="248" stroke="#1E293B" stroke-width="2.4"/>
      <line x1="56" y1="248" x2="56" y2="44" stroke="#1E293B" stroke-width="2.4"/>
      <path d="M108 82 Q 160 112 222 126 Q 254 176 286 206 Q 214 196 154 178 Q 130 132 108 82 Z" fill="#FED7AA" fill-opacity="0.55" stroke="#EA580C" stroke-width="2.4"/>
      <circle cx="108" cy="82" r="4" fill="#DC2626"/>
      <circle cx="222" cy="126" r="4" fill="#DC2626"/>
      <circle cx="286" cy="206" r="4" fill="#2563EB"/>
      <circle cx="154" cy="178" r="4" fill="#2563EB"/>
    `),
    labelMap: [
      pin('cv1', 'Isothermal (T_H)', 0.41, 0.34, 0.68, 0.22, P.pink),
      pin('cv2', 'Adiabatic Exp.', 0.63, 0.56, 0.85, 0.54, P.peach),
      pin('cv3', 'Isothermal (T_C)', 0.54, 0.65, 0.42, 0.86, P.sky),
    ],
    builtIn: true,
  },

  // ==========================================================================
  // CHEMISTRY (9 assets)
  // ==========================================================================
  {
    id: 'chem-benzene',
    title: 'Benzene Ring (Aromatic)',
    subject: 'chemistry',
    subCategory: 'Organic',
    viewType: 'schematic',
    keywords: ['benzene', 'aromatic', 'organic', 'ring', 'hexagonal'],
    synonyms: ['c6h6', 'phenyl', 'delocalized', 'resonance'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'organic-ring',
      category: 'chemistry',
      ringType: 'benzene',
      substituents: ['OH', '', 'NO2', '', 'CH3', ''],
    }),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'chem-chair',
    title: 'Cyclohexane Chair Conformation',
    subject: 'chemistry',
    subCategory: 'Organic',
    viewType: 'schematic',
    keywords: ['cyclohexane', 'chair', 'conformation', 'axial', 'equatorial'],
    synonyms: ['stereochemistry', 'ring flip', 'organic'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'organic-ring',
      category: 'chemistry',
      ringType: 'chair',
      substituents: ['CH3', '', '', 'Cl', '', ''],
    }),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'chem-exo-profile',
    title: 'Exothermic Energy Profile',
    subject: 'chemistry',
    subCategory: 'Graphs',
    viewType: 'graph',
    keywords: ['exothermic', 'activation energy', 'enthalpy', 'transition state'],
    synonyms: ['reaction coordinate', 'delta h', 'kinetics', 'catalyst'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'reaction-energy',
      category: 'chemistry',
      reactionMode: 'exothermic',
      activationEnergy: 72,
      deltaH: 58,
    }),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'chem-endo-profile',
    title: 'Endothermic Energy Profile',
    subject: 'chemistry',
    subCategory: 'Graphs',
    viewType: 'graph',
    keywords: ['endothermic', 'energy profile', 'enthalpy', 'activation'],
    synonyms: ['heat absorbed', 'reaction graph', 'delta h positive'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'reaction-energy',
      category: 'chemistry',
      reactionMode: 'endothermic',
      activationEnergy: 65,
      deltaH: 55,
    }),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'chem-titration',
    title: 'Acid–Base Titration Setup',
    subject: 'chemistry',
    subCategory: 'Lab Glassware',
    viewType: 'schematic',
    keywords: ['titration', 'burette', 'flask', 'analyte', 'titrant'],
    synonyms: ['lab setup', 'equivalence point', 'indicator', 'stopcock'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'lab-apparatus',
      category: 'chemistry',
      apparatusType: 'titration',
    }),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'chem-distillation',
    title: 'Simple Distillation Apparatus',
    subject: 'chemistry',
    subCategory: 'Lab Glassware',
    viewType: 'schematic',
    keywords: ['distillation', 'condenser', 'liebig', 'flask', 'thermometer'],
    synonyms: ['boiling point', 'separation', 'distillate', 'lab'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'lab-apparatus',
      category: 'chemistry',
      apparatusType: 'distillation',
    }),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'chem-orbitals',
    title: 'Atomic s, p & d Orbitals',
    subject: 'chemistry',
    subCategory: 'Inorganic & Orbitals',
    viewType: 'schematic',
    keywords: ['orbital', 'quantum', 's orbital', 'p orbital', 'd orbital'],
    synonyms: ['electron cloud', 'dumbbell', 'cloverleaf', 'atomic structure'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <circle cx="88" cy="150" r="36" fill="#BAE6FD" stroke="#0369A1" stroke-width="2.2"/>
      <ellipse cx="200" cy="112" rx="22" ry="38" fill="#FBCFE8" stroke="#9D174D" stroke-width="2.2"/>
      <ellipse cx="200" cy="188" rx="22" ry="38" fill="#FBCFE8" stroke="#9D174D" stroke-width="2.2"/>
      <ellipse cx="312" cy="122" rx="16" ry="28" transform="rotate(45 312 122)" fill="#DDD6FE" stroke="#6D28D9" stroke-width="2"/>
      <ellipse cx="312" cy="178" rx="16" ry="28" transform="rotate(45 312 178)" fill="#DDD6FE" stroke="#6D28D9" stroke-width="2"/>
      <ellipse cx="312" cy="122" rx="16" ry="28" transform="rotate(-45 312 122)" fill="#BBF7D0" stroke="#15803D" stroke-width="2"/>
      <ellipse cx="312" cy="178" rx="16" ry="28" transform="rotate(-45 312 178)" fill="#BBF7D0" stroke="#15803D" stroke-width="2"/>
    `),
    labelMap: [
      pin('ob1', 's-Orbital', 0.22, 0.50, 0.22, 0.80, P.sky),
      pin('ob2', 'p-Orbital', 0.50, 0.36, 0.50, 0.84, P.pink),
      pin('ob3', 'd-Orbital', 0.78, 0.50, 0.78, 0.84, P.lav),
    ],
    builtIn: true,
  },
  {
    id: 'chem-glassware-set',
    title: 'Beaker & Conical Flask',
    subject: 'chemistry',
    subCategory: 'Lab Glassware',
    viewType: 'exterior',
    keywords: ['beaker', 'flask', 'erlenmeyer', 'glassware', 'lab'],
    synonyms: ['chemistry lab', 'solution', 'reagent'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <rect x="86" y="102" width="88" height="128" rx="6" fill="#F0F9FF" stroke="#1E293B" stroke-width="2.4"/>
      <rect x="88" y="156" width="84" height="72" fill="#BAE6FD" fill-opacity="0.7"/>
      <polygon points="246,96 278,96 318,230 206,230" fill="#FDF2F8" stroke="#1E293B" stroke-width="2.4" stroke-linejoin="round"/>
      <polygon points="222,182 302,182 316,228 208,228" fill="#FBCFE8" fill-opacity="0.78"/>
    `),
    labelMap: [
      pin('gl1', 'Beaker', 0.32, 0.50, 0.32, 0.86, P.sky),
      pin('gl2', 'Conical Flask', 0.66, 0.56, 0.68, 0.86, P.pink),
    ],
    builtIn: true,
  },
  {
    id: 'chem-hbond',
    title: 'Water Hydrogen Bonding',
    subject: 'chemistry',
    subCategory: 'Inorganic & Orbitals',
    viewType: 'schematic',
    keywords: ['hydrogen bond', 'water', 'polar', 'h2o', 'dipole'],
    synonyms: ['intermolecular', 'electronegativity', 'covalent'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <circle cx="116" cy="150" r="24" fill="#FCA5A5" stroke="#991B1B" stroke-width="2.2"/>
      <circle cx="84" cy="186" r="14" fill="#E2E8F0" stroke="#1E293B" stroke-width="2"/>
      <circle cx="152" cy="150" r="14" fill="#E2E8F0" stroke="#1E293B" stroke-width="2"/>
      <line x1="168" y1="150" x2="256" y2="150" stroke="#2563EB" stroke-width="3" stroke-dasharray="6 5"/>
      <circle cx="284" cy="150" r="24" fill="#FCA5A5" stroke="#991B1B" stroke-width="2.2"/>
      <circle cx="318" cy="116" r="14" fill="#E2E8F0" stroke="#1E293B" stroke-width="2"/>
      <circle cx="318" cy="186" r="14" fill="#E2E8F0" stroke="#1E293B" stroke-width="2"/>
    `),
    labelMap: [
      pin('hb1', 'δ⁻ Oxygen', 0.29, 0.48, 0.26, 0.20, P.pink),
      pin('hb2', 'H-Bond', 0.53, 0.50, 0.53, 0.24, P.sky),
      pin('hb3', 'δ⁺ Hydrogen', 0.38, 0.52, 0.38, 0.80, P.yellow),
    ],
    builtIn: true,
  },

  // ==========================================================================
  // CS & MATH (9 assets)
  // ==========================================================================
  {
    id: 'cs-bst',
    title: 'Binary Search Tree (BST)',
    subject: 'cs-math',
    subCategory: 'Data Structures',
    viewType: 'schematic',
    keywords: ['bst', 'binary tree', 'tree', 'data structure', 'dsa'],
    synonyms: ['search tree', 'root', 'leaf', 'inorder'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'data-structure',
      category: 'cs-math',
      dsType: 'bst',
      dsInput: '50, 30, 70, 20, 40, 60, 80',
    }),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'cs-linked-list',
    title: 'Singly Linked List',
    subject: 'cs-math',
    subCategory: 'Data Structures',
    viewType: 'schematic',
    keywords: ['linked list', 'pointer', 'node', 'null', 'dsa'],
    synonyms: ['singly linked', 'head', 'next'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'data-structure',
      category: 'cs-math',
      dsType: 'linked-list',
      dsInput: '10, 20, 30, 40, 50',
    }),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'cs-stack',
    title: 'Stack (LIFO Structure)',
    subject: 'cs-math',
    subCategory: 'Data Structures',
    viewType: 'schematic',
    keywords: ['stack', 'lifo', 'push', 'pop', 'top', 'dsa'],
    synonyms: ['call stack', 'last in first out'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'data-structure',
      category: 'cs-math',
      dsType: 'stack',
      dsInput: '12, 24, 36, 48',
    }),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'cs-normal-dist',
    title: 'Normal Distribution Bell Curve',
    subject: 'cs-math',
    subCategory: 'ML & Stats',
    viewType: 'graph',
    keywords: ['normal', 'gaussian', 'bell curve', 'sigma', 'statistics', 'ml'],
    synonyms: ['empirical rule', '68-95-99.7', 'std dev', 'variance'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'normal-dist',
      category: 'cs-math',
      distMean: 0,
      distSigma: 1,
      showSigmaRegions: true,
    }),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'cs-xor-gate',
    title: 'XOR Logic Gate & Table',
    subject: 'cs-math',
    subCategory: 'Logic',
    viewType: 'schematic',
    keywords: ['xor', 'logic gate', 'boolean', 'truth table', 'digital'],
    synonyms: ['exclusive or', 'gate', 'circuit logic'],
    isInlineSvg: true,
    width: 680,
    height: 400,
    artSrc: renderStemDiagramToSvg({
      kind: 'logic-gates',
      category: 'cs-math',
      gateType: 'XOR',
      gateInputA: 'A',
      gateInputB: 'B',
    }),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'cs-neural-net',
    title: 'Neural Network Layers',
    subject: 'cs-math',
    subCategory: 'ML & Stats',
    viewType: 'schematic',
    keywords: ['neural network', 'deep learning', 'ml', 'hidden layer', 'perceptron'],
    synonyms: ['ai', 'mlp', 'weights', 'input layer', 'output layer'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      ${[86, 150, 214].map(y1 => [64, 120, 180, 236].map(y2 => `<line x1="92" y1="${y1}" x2="200" y2="${y2}" stroke="#94A3B8" stroke-width="1.2"/>`).join('')).join('')}
      ${[64, 120, 180, 236].map(y1 => [116, 184].map(y2 => `<line x1="200" y1="${y1}" x2="308" y2="${y2}" stroke="#94A3B8" stroke-width="1.2"/>`).join('')).join('')}
      ${[86, 150, 214].map(y => `<circle cx="92" cy="${y}" r="14" fill="#BAE6FD" stroke="#0284C7" stroke-width="2"/>`).join('')}
      ${[64, 120, 180, 236].map(y => `<circle cx="200" cy="${y}" r="14" fill="#DDD6FE" stroke="#6D28D9" stroke-width="2"/>`).join('')}
      ${[116, 184].map(y => `<circle cx="308" cy="${y}" r="14" fill="#BBF7D0" stroke="#15803D" stroke-width="2"/>`).join('')}
    `),
    labelMap: [
      pin('nn1', 'Input Layer', 0.23, 0.22, 0.23, 0.08, P.sky),
      pin('nn2', 'Hidden Layer', 0.50, 0.21, 0.50, 0.08, P.lav),
      pin('nn3', 'Output Layer', 0.77, 0.36, 0.77, 0.08, P.mint),
    ],
    builtIn: true,
  },
  {
    id: 'cs-unit-circle',
    title: 'Trigonometry Unit Circle',
    subject: 'cs-math',
    subCategory: 'Coordinate Grids',
    viewType: 'graph',
    keywords: ['unit circle', 'trig', 'sin', 'cos', 'radian', 'math'],
    synonyms: ['trigonometry', 'angle', 'pi', 'quadrant'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      <line x1="72" y1="150" x2="328" y2="150" stroke="#1E293B" stroke-width="1.8"/>
      <line x1="200" y1="30" x2="200" y2="270" stroke="#1E293B" stroke-width="1.8"/>
      <circle cx="200" cy="150" r="88" fill="none" stroke="#2563EB" stroke-width="2.4"/>
      <line x1="200" y1="150" x2="262" y2="88" stroke="#DC2626" stroke-width="2.6"/>
      <line x1="262" y1="88" x2="262" y2="150" stroke="#0F766E" stroke-width="2" stroke-dasharray="4 3"/>
      <circle cx="262" cy="88" r="4.5" fill="#DC2626"/>
    `),
    labelMap: [
      pin('uc1', '(cos θ, sin θ)', 0.66, 0.29, 0.84, 0.16, P.pink),
      pin('uc2', 'r = 1', 0.58, 0.40, 0.34, 0.24, P.sky),
      pin('uc3', 'sin θ', 0.66, 0.42, 0.86, 0.46, P.mint),
    ],
    builtIn: true,
  },
  {
    id: 'cs-cartesian',
    title: 'Cartesian Coordinate Grid',
    subject: 'cs-math',
    subCategory: 'Coordinate Grids',
    viewType: 'graph',
    keywords: ['coordinate', 'cartesian', 'axes', 'graph', 'grid', 'xy'],
    synonyms: ['plot', 'quadrants', 'origin', 'plane'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      ${[0,1,2,3,4,5,6,7,8].map(i => `<line x1="${80 + i * 30}" y1="30" x2="${80 + i * 30}" y2="270" stroke="#CBD5E1" stroke-width="1"/>`).join('')}
      ${[0,1,2,3,4,5,6,7,8].map(i => `<line x1="80" y1="${30 + i * 30}" x2="320" y2="${30 + i * 30}" stroke="#CBD5E1" stroke-width="1"/>`).join('')}
      <line x1="68" y1="150" x2="336" y2="150" stroke="#1E293B" stroke-width="2.4"/>
      <line x1="200" y1="278" x2="200" y2="22" stroke="#1E293B" stroke-width="2.4"/>
    `),
    labelMap: [
      pin('cg1', 'Origin (0,0)', 0.50, 0.50, 0.30, 0.62, P.yellow),
      pin('cg2', 'Q I (+,+)', 0.66, 0.30, 0.84, 0.24, P.mint),
      pin('cg3', 'Q II (−,+)', 0.34, 0.30, 0.16, 0.24, P.sky),
    ],
    builtIn: true,
  },
  {
    id: 'cs-osi-model',
    title: 'OSI 7-Layer Stack',
    subject: 'cs-math',
    subCategory: 'Data Structures',
    viewType: 'system',
    keywords: ['osi', 'networking', 'tcp', 'http', 'layers', 'protocol'],
    synonyms: ['network stack', 'physical', 'transport', 'application'],
    isInlineSvg: true,
    width: 400,
    height: 300,
    artSrc: svgWrap(`
      ${['#FBCFE8','#DDD6FE','#BAE6FD','#BBF7D0','#FEF08A','#FED7AA','#E2E8F0'].map((c, i) => `<rect x="96" y="${26 + i * 35}" width="208" height="29" rx="5" fill="${c}" stroke="#1E293B" stroke-width="1.6"/>`).join('')}
    `),
    labelMap: [
      pin('os1', 'L7 Application', 0.50, 0.13, 0.85, 0.13, P.pink),
      pin('os2', 'L4 Transport', 0.50, 0.48, 0.85, 0.48, P.mint),
      pin('os3', 'L1 Physical', 0.50, 0.83, 0.85, 0.83, P.yellow),
    ],
    builtIn: true,
  },

  // ==========================================================================
  // STUDY ACCENTS (10 hand-drawn notebook accents, arrows, tape, banners)
  // ==========================================================================
  {
    id: 'acc-arrow-curve-right',
    title: 'Hand-Drawn Curved Arrow',
    subject: 'accents',
    subCategory: 'Hand-drawn Arrows',
    viewType: 'accent',
    keywords: ['arrow', 'curved', 'pointer', 'doodle', 'callout'],
    synonyms: ['hand drawn arrow', 'flow arrow'],
    isInlineSvg: true,
    width: 300,
    height: 140,
    artSrc: svgWrap(`<path d="M24 102 C82 28 188 22 264 78" stroke="#1E293B" stroke-width="5" stroke-linecap="round"/><path d="M244 82 L268 80 L256 56" stroke="#1E293B" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`, 300, 140),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'acc-arrow-loop',
    title: 'Double-Loop Accent Arrow',
    subject: 'accents',
    subCategory: 'Hand-drawn Arrows',
    viewType: 'accent',
    keywords: ['loop', 'arrow', 'swirl', 'highlight', 'doodle'],
    synonyms: ['cycle arrow', 'curved loop'],
    isInlineSvg: true,
    width: 300,
    height: 140,
    artSrc: svgWrap(`<path d="M22 92 C98 92 128 24 98 24 C68 24 92 98 188 94 C228 92 250 74 268 58" stroke="#D93025" stroke-width="4.5" stroke-linecap="round"/><path d="M246 56 L270 56 L264 80" stroke="#D93025" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`, 300, 140),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'acc-brace-left',
    title: 'Curved Bracket (Left)',
    subject: 'accents',
    subCategory: 'Curved Brackets',
    viewType: 'accent',
    keywords: ['bracket', 'brace', 'curly', 'group', 'summary'],
    synonyms: ['curly bracket', 'grouping brace'],
    isInlineSvg: true,
    width: 140,
    height: 300,
    artSrc: svgWrap(`<path d="M104 20 C62 20 72 132 34 150 C72 168 62 280 104 280" stroke="#1E293B" stroke-width="5" stroke-linecap="round"/>`, 140, 300),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'acc-brace-right',
    title: 'Curved Bracket (Right)',
    subject: 'accents',
    subCategory: 'Curved Brackets',
    viewType: 'accent',
    keywords: ['bracket', 'brace', 'right', 'curly'],
    synonyms: ['closing brace', 'group'],
    isInlineSvg: true,
    width: 140,
    height: 300,
    artSrc: svgWrap(`<path d="M36 20 C78 20 68 132 106 150 C68 168 78 280 36 280" stroke="#1E293B" stroke-width="5" stroke-linecap="round"/>`, 140, 300),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'acc-tape-yellow',
    title: 'Washi Tape — Soft Yellow',
    subject: 'accents',
    subCategory: 'Sticky Tape',
    viewType: 'accent',
    keywords: ['tape', 'washi', 'sticky', 'yellow', 'aesthetic'],
    synonyms: ['masking tape', 'scrapbook', 'pastel tape'],
    isInlineSvg: true,
    width: 320,
    height: 90,
    artSrc: svgWrap(`<polygon points="12,18 308,16 300,45 312,72 16,74 24,44" fill="#FEF08A" fill-opacity="0.82" stroke="#EAB308" stroke-width="1.5"/>`, 320, 90),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'acc-tape-pink',
    title: 'Washi Tape — Blush Pink',
    subject: 'accents',
    subCategory: 'Sticky Tape',
    viewType: 'accent',
    keywords: ['tape', 'washi', 'pink', 'pastel', 'sticky'],
    synonyms: ['blush tape', 'decorative strip'],
    isInlineSvg: true,
    width: 320,
    height: 90,
    artSrc: svgWrap(`<polygon points="14,16 306,20 296,46 310,74 10,72 22,42" fill="#FBCFE8" fill-opacity="0.82" stroke="#EC4899" stroke-width="1.5"/>`, 320, 90),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'acc-tape-mint',
    title: 'Washi Tape — Mint Green',
    subject: 'accents',
    subCategory: 'Sticky Tape',
    viewType: 'accent',
    keywords: ['tape', 'washi', 'mint', 'green', 'pastel'],
    synonyms: ['sage tape', 'sticky strip'],
    isInlineSvg: true,
    width: 320,
    height: 90,
    artSrc: svgWrap(`<polygon points="10,18 310,14 300,44 312,74 14,72 24,45" fill="#BBF7D0" fill-opacity="0.82" stroke="#22C55E" stroke-width="1.5"/>`, 320, 90),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'acc-banner-ribbon',
    title: 'Hand-Drawn Title Ribbon Banner',
    subject: 'accents',
    subCategory: 'Banner Headers',
    viewType: 'accent',
    keywords: ['banner', 'ribbon', 'header', 'title', 'scroll'],
    synonyms: ['heading accent', 'notebook header'],
    isInlineSvg: true,
    width: 400,
    height: 120,
    artSrc: svgWrap(`<polygon points="22,40 82,40 82,92 22,92 42,66" fill="#FED7AA" stroke="#1E293B" stroke-width="2.4"/><polygon points="378,40 318,40 318,92 378,92 358,66" fill="#FED7AA" stroke="#1E293B" stroke-width="2.4"/><rect x="64" y="24" width="272" height="58" rx="6" fill="#FEF9C3" stroke="#1E293B" stroke-width="2.6"/>`, 400, 120),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'acc-badge-123',
    title: 'Numbered Step Badges (1–3)',
    subject: 'accents',
    subCategory: 'Numbered Badges',
    viewType: 'accent',
    keywords: ['number', 'badge', 'step', 'circle', 'list'],
    synonyms: ['1 2 3', 'ordered badge', 'icon'],
    isInlineSvg: true,
    width: 300,
    height: 110,
    artSrc: svgWrap(`
      <circle cx="58" cy="55" r="34" fill="#FEF08A" stroke="#1E293B" stroke-width="3"/><text x="58" y="68" text-anchor="middle" font-family="system-ui, sans-serif" font-size="36" font-weight="800" fill="#1E293B">1</text>
      <circle cx="150" cy="55" r="34" fill="#BBF7D0" stroke="#1E293B" stroke-width="3"/><text x="150" y="68" text-anchor="middle" font-family="system-ui, sans-serif" font-size="36" font-weight="800" fill="#1E293B">2</text>
      <circle cx="242" cy="55" r="34" fill="#BAE6FD" stroke="#1E293B" stroke-width="3"/><text x="242" y="68" text-anchor="middle" font-family="system-ui, sans-serif" font-size="36" font-weight="800" fill="#1E293B">3</text>
    `, 300, 110),
    labelMap: [],
    builtIn: true,
  },
  {
    id: 'acc-starburst',
    title: 'Important Starburst Callout',
    subject: 'accents',
    subCategory: 'Banner Headers',
    viewType: 'accent',
    keywords: ['star', 'burst', 'important', 'exam', 'callout'],
    synonyms: ['highlight badge', 'key point', 'alert'],
    isInlineSvg: true,
    width: 220,
    height: 180,
    artSrc: svgWrap(`<polygon points="110,10 132,54 180,32 162,78 210,96 164,116 178,162 130,136 110,174 88,136 42,162 56,116 10,96 58,78 40,32 88,54" fill="#FBCFE8" stroke="#BE185D" stroke-width="2.6" stroke-linejoin="round"/>`, 220, 180),
    labelMap: [],
    builtIn: true,
  },
  ...SLICER_VAULT_ASSETS,
];
