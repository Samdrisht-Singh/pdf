/**
 * Offline-ready SVG data URL assets for the Digital Stickers & Washi Tape Drawer.
 * All SVGs are static, trusted constants rendered strictly via <img> tags (never raw HTML).
 * Reuses existing palette concepts from notePowerEngine & stickyNotesEngine.
 */

export type StickerDrawerCategory = 'notes-flags' | 'washi' | 'badges' | 'custom';

export interface DrawerStickerAsset {
  id: string;
  label: string;
  category: Exclude<StickerDrawerCategory, 'custom'>;
  kind: 'sticker' | 'washi' | 'arrow-flag' | 'index-tab' | 'sticky-note';
  /** Data URL ready for <img> & PDF baking via PdfAnnotation (tool: 'image') */
  dataUrl: string;
  /** Default normalized width relative to page width */
  defaultW: number;
  /** Natural aspect ratio width / height */
  aspectRatio: number;
  /** Optional sticky color hex when kind is sticky-note / arrow-flag / index-tab */
  color?: string;
  edgeSide?: 'left' | 'right';
}

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

function buildWashiSvg(
  id: string,
  base: string,
  stripe: string,
  pattern: 'diag' | 'grid' | 'dots' | 'solid',
  vertical: boolean
): string {
  const w = vertical ? 54 : 260;
  const h = vertical ? 240 : 48;
  const patBody =
    pattern === 'diag'
      ? `<pattern id="p-${id}" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="16" height="16" fill="${base}"/><rect width="7" height="16" fill="${stripe}"/></pattern>`
      : pattern === 'grid'
        ? `<pattern id="p-${id}" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="${base}"/><path d="M14 0H0V14" fill="none" stroke="${stripe}" stroke-width="1.5"/></pattern>`
        : pattern === 'dots'
          ? `<pattern id="p-${id}" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="${base}"/><circle cx="7" cy="7" r="2.2" fill="${stripe}"/></pattern>`
          : `<linearGradient id="p-${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${base}"/><stop offset="100%" stop-color="${stripe}"/></linearGradient>`;
  const tornPath = vertical
    ? `M2,0 L52,0 L52,232 L46,240 L38,233 L30,240 L22,232 L14,240 L6,233 L2,240 Z`
    : `M0,3 L6,0 L254,0 L260,5 L254,13 L260,21 L254,29 L260,37 L254,48 L6,48 L0,41 L5,32 L0,22 L5,12 Z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <defs>${patBody}</defs>
    <path d="${tornPath}" fill="url(#p-${id})" opacity="0.82"/>
    <path d="${tornPath}" fill="none" stroke="${stripe}" stroke-opacity="0.45" stroke-width="1"/>
  </svg>`;
}

function buildArrowFlagSvg(bg: string, border: string, textColor: string, label: string, side: 'left' | 'right'): string {
  const path =
    side === 'right'
      ? 'M2,6 L112,6 L138,24 L112,42 L2,42 Z'
      : 'M138,6 L28,6 L2,24 L28,42 L138,42 Z';
  const tx = side === 'right' ? 58 : 82;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 48" width="140" height="48">
    <path d="${path}" fill="${bg}" stroke="${border}" stroke-width="2" stroke-linejoin="round"/>
    <text x="${tx}" y="29" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="${textColor}">${label}</text>
  </svg>`;
}

function buildBadgeSvg(bg: string, stroke: string, iconMarkup: string, label?: string): string {
  if (label) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 44" width="140" height="44">
      <rect x="2" y="2" width="136" height="40" rx="20" fill="${bg}" stroke="${stroke}" stroke-width="2"/>
      <g transform="translate(14,10)">${iconMarkup}</g>
      <text x="82" y="27" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="${stroke}">${label}</text>
    </svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="80" height="80">
    <circle cx="40" cy="40" r="35" fill="${bg}" stroke="${stroke}" stroke-width="2.5"/>
    <g transform="translate(20,20) scale(1.65)">${iconMarkup}</g>
  </svg>`;
}

export const DRAWER_NOTES_AND_FLAGS: DrawerStickerAsset[] = [
  // Compact square & rectangular sticky notes (pastel + neon)
  {
    id: 'sticky-pastel-yellow',
    label: 'Yellow Square',
    category: 'notes-flags',
    kind: 'sticky-note',
    color: '#FEF08A',
    defaultW: 0.16,
    aspectRatio: 1.02,
    dataUrl: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 90"><rect x="8" y="8" width="74" height="74" rx="4" fill="#FEF08A" stroke="#EAB308" stroke-width="1.5"/></svg>`),
  },
  {
    id: 'sticky-pastel-pink',
    label: 'Pink Square',
    category: 'notes-flags',
    kind: 'sticky-note',
    color: '#FBCFE8',
    defaultW: 0.16,
    aspectRatio: 1.02,
    dataUrl: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 90"><rect x="8" y="8" width="74" height="74" rx="4" fill="#FBCFE8" stroke="#EC4899" stroke-width="1.5"/></svg>`),
  },
  {
    id: 'sticky-pastel-blue',
    label: 'Blue Pad',
    category: 'notes-flags',
    kind: 'sticky-note',
    color: '#BFDBFE',
    defaultW: 0.145,
    aspectRatio: 0.72,
    dataUrl: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70 96"><rect x="6" y="6" width="58" height="84" rx="4" fill="#BFDBFE" stroke="#3B82F6" stroke-width="1.5"/></svg>`),
  },
  {
    id: 'sticky-pastel-green',
    label: 'Green Pad',
    category: 'notes-flags',
    kind: 'sticky-note',
    color: '#D9F99D',
    defaultW: 0.145,
    aspectRatio: 0.85,
    dataUrl: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 94"><rect x="6" y="6" width="68" height="82" rx="4" fill="#D9F99D" stroke="#65A30D" stroke-width="1.5"/></svg>`),
  },
  // Slim vertical strip sticky notes (like real organizer tab sheets)
  {
    id: 'sticky-strip-v-lime',
    label: 'Lime Strip (V)',
    category: 'notes-flags',
    kind: 'sticky-note',
    color: '#BEF264',
    defaultW: 0.068,
    aspectRatio: 0.42,
    dataUrl: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 96"><rect x="4" y="4" width="34" height="88" rx="3" fill="#BEF264" stroke="#65A30D" stroke-width="1.5"/></svg>`),
  },
  {
    id: 'sticky-strip-v-pink',
    label: 'Pink Strip (V)',
    category: 'notes-flags',
    kind: 'sticky-note',
    color: '#F9A8D4',
    defaultW: 0.068,
    aspectRatio: 0.42,
    dataUrl: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 96"><rect x="4" y="4" width="34" height="88" rx="3" fill="#F9A8D4" stroke="#DB2777" stroke-width="1.5"/></svg>`),
  },
  {
    id: 'sticky-strip-v-yellow',
    label: 'Yellow Strip (V)',
    category: 'notes-flags',
    kind: 'sticky-note',
    color: '#FEF08A',
    defaultW: 0.068,
    aspectRatio: 0.42,
    dataUrl: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 96"><rect x="4" y="4" width="34" height="88" rx="3" fill="#FEF08A" stroke="#CA8A04" stroke-width="1.5"/></svg>`),
  },
  {
    id: 'sticky-strip-v-orange',
    label: 'Orange Strip (V)',
    category: 'notes-flags',
    kind: 'sticky-note',
    color: '#FDBA74',
    defaultW: 0.068,
    aspectRatio: 0.42,
    dataUrl: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 96"><rect x="4" y="4" width="34" height="88" rx="3" fill="#FDBA74" stroke="#EA580C" stroke-width="1.5"/></svg>`),
  },
  // Horizontal label strip & wide memo banner
  {
    id: 'sticky-strip-h-peach',
    label: 'Label Strip (H)',
    category: 'notes-flags',
    kind: 'sticky-note',
    color: '#FDBA74',
    defaultW: 0.22,
    aspectRatio: 3.4,
    dataUrl: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 42"><rect x="4" y="5" width="124" height="32" rx="3" fill="#FDBA74" stroke="#EA580C" stroke-width="1.5"/></svg>`),
  },
  {
    id: 'sticky-wide-pink',
    label: 'Wide Memo',
    category: 'notes-flags',
    kind: 'sticky-note',
    color: '#F9A8D4',
    defaultW: 0.3,
    aspectRatio: 2.15,
    dataUrl: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 60"><rect x="4" y="5" width="120" height="50" rx="4" fill="#F9A8D4" stroke="#DB2777" stroke-width="1.5"/></svg>`),
  },
  {
    id: 'sticky-neon-purple',
    label: 'Purple Square',
    category: 'notes-flags',
    kind: 'sticky-note',
    color: '#D8B4FE',
    defaultW: 0.16,
    aspectRatio: 1.02,
    dataUrl: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 90"><rect x="8" y="8" width="74" height="74" rx="4" fill="#D8B4FE" stroke="#9333EA" stroke-width="1.5"/></svg>`),
  },
  {
    id: 'sticky-neon-orange',
    label: 'Orange Square',
    category: 'notes-flags',
    kind: 'sticky-note',
    color: '#FDBA74',
    defaultW: 0.16,
    aspectRatio: 1.02,
    dataUrl: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 90"><rect x="8" y="8" width="74" height="74" rx="4" fill="#FDBA74" stroke="#EA580C" stroke-width="1.5"/></svg>`),
  },
  // Compact Pointed Arrow Flags / Callout Pointers
  {
    id: 'arrow-flag-right-orange',
    label: 'Orange Flag →',
    category: 'notes-flags',
    kind: 'arrow-flag',
    color: '#FDBA74',
    edgeSide: 'right',
    defaultW: 0.145,
    aspectRatio: 3.1,
    dataUrl: svgDataUrl(buildArrowFlagSvg('#FDBA74', '#EA580C', '#7C2D12', 'NOTE', 'right')),
  },
  {
    id: 'arrow-flag-right-yellow',
    label: 'Key Point →',
    category: 'notes-flags',
    kind: 'arrow-flag',
    color: '#FEFF6E',
    edgeSide: 'right',
    defaultW: 0.145,
    aspectRatio: 3.1,
    dataUrl: svgDataUrl(buildArrowFlagSvg('#FEFF6E', '#CA8A04', '#422006', 'KEY POINT', 'right')),
  },
  {
    id: 'arrow-flag-left-pink',
    label: '← Important',
    category: 'notes-flags',
    kind: 'arrow-flag',
    color: '#FF8AD8',
    edgeSide: 'left',
    defaultW: 0.145,
    aspectRatio: 3.1,
    dataUrl: svgDataUrl(buildArrowFlagSvg('#FF8AD8', '#BE185D', '#500724', 'IMPORTANT', 'left')),
  },
  {
    id: 'arrow-flag-right-blue',
    label: 'Exam Tip →',
    category: 'notes-flags',
    kind: 'arrow-flag',
    color: '#7DD3FC',
    edgeSide: 'right',
    defaultW: 0.145,
    aspectRatio: 3.1,
    dataUrl: svgDataUrl(buildArrowFlagSvg('#7DD3FC', '#0369A1', '#082F49', 'EXAM TIP', 'right')),
  },
  {
    id: 'arrow-flag-left-green',
    label: '← Revise',
    category: 'notes-flags',
    kind: 'arrow-flag',
    color: '#86EFAC',
    edgeSide: 'left',
    defaultW: 0.145,
    aspectRatio: 3.1,
    dataUrl: svgDataUrl(buildArrowFlagSvg('#86EFAC', '#15803D', '#052E16', 'REVISE', 'left')),
  },
  // Slim Edge Index Tabs / Margin Bookmarks
  {
    id: 'index-tab-right-orange',
    label: 'Page Tab →',
    category: 'notes-flags',
    kind: 'index-tab',
    color: '#FDBA74',
    edgeSide: 'right',
    defaultW: 0.1,
    aspectRatio: 2.5,
    dataUrl: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 110 40"><path d="M12,4 L106,4 L106,36 L12,36 Q2,36 2,20 Q2,4 12,4 Z" fill="#FDBA74" stroke="#EA580C" stroke-width="2"/><text x="58" y="25" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#7C2D12">TAB</text></svg>`),
  },
  {
    id: 'index-tab-left-purple',
    label: '← Page Tab',
    category: 'notes-flags',
    kind: 'index-tab',
    color: '#D8B4FE',
    edgeSide: 'left',
    defaultW: 0.1,
    aspectRatio: 2.5,
    dataUrl: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 110 40"><path d="M4,4 L98,4 Q108,4 108,20 Q108,36 98,36 L4,36 Z" fill="#D8B4FE" stroke="#9333EA" stroke-width="2"/><text x="52" y="25" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#4C1D95">TAB</text></svg>`),
  },
  {
    id: 'index-tab-right-green',
    label: 'Green Tab →',
    category: 'notes-flags',
    kind: 'index-tab',
    color: '#BEF264',
    edgeSide: 'right',
    defaultW: 0.1,
    aspectRatio: 2.5,
    dataUrl: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 110 40"><path d="M12,4 L106,4 L106,36 L12,36 Q2,36 2,20 Q2,4 12,4 Z" fill="#BEF264" stroke="#65A30D" stroke-width="2"/><text x="58" y="25" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#365314">TAB</text></svg>`),
  },
];

export const DRAWER_WASHI_TAPES: DrawerStickerAsset[] = [
  {id: 'washi-h-pink-dots', label: 'Blush Dots (H)', category: 'washi', kind: 'washi', defaultW: 0.24, aspectRatio: 260 / 48, dataUrl: svgDataUrl(buildWashiSvg('hp', '#FCE7F3', '#F472B6', 'dots', false))},
  {id: 'washi-h-amber-stripe', label: 'Butter Stripe (H)', category: 'washi', kind: 'washi', defaultW: 0.24, aspectRatio: 260 / 48, dataUrl: svgDataUrl(buildWashiSvg('ha', '#FEF3C7', '#F59E0B', 'diag', false))},
  {id: 'washi-h-sage-grid', label: 'Sage Grid (H)', category: 'washi', kind: 'washi', defaultW: 0.24, aspectRatio: 260 / 48, dataUrl: svgDataUrl(buildWashiSvg('hs', '#DCFCE7', '#4ADE80', 'grid', false))},
  {id: 'washi-h-sky-diag', label: 'Sky Stripe (H)', category: 'washi', kind: 'washi', defaultW: 0.24, aspectRatio: 260 / 48, dataUrl: svgDataUrl(buildWashiSvg('hb', '#DBEAFE', '#60A5FA', 'diag', false))},
  {id: 'washi-h-lavender-grid', label: 'Lavender Grid (H)', category: 'washi', kind: 'washi', defaultW: 0.24, aspectRatio: 260 / 48, dataUrl: svgDataUrl(buildWashiSvg('hl', '#EDE9FE', '#A78BFA', 'grid', false))},
  {id: 'washi-h-kraft', label: 'Kraft Paper (H)', category: 'washi', kind: 'washi', defaultW: 0.24, aspectRatio: 260 / 48, dataUrl: svgDataUrl(buildWashiSvg('hk', '#E7D5B8', '#D1B38A', 'solid', false))},
  {id: 'washi-v-pink-diag', label: 'Rose Strip (V)', category: 'washi', kind: 'washi', defaultW: 0.055, aspectRatio: 54 / 240, dataUrl: svgDataUrl(buildWashiSvg('vp', '#FCE7F3', '#F472B6', 'diag', true))},
  {id: 'washi-v-mint-dots', label: 'Mint Dots (V)', category: 'washi', kind: 'washi', defaultW: 0.055, aspectRatio: 54 / 240, dataUrl: svgDataUrl(buildWashiSvg('vm', '#DCFCE7', '#34D399', 'dots', true))},
];

export const DRAWER_STUDY_BADGES: DrawerStickerAsset[] = [
  {id: 'badge-star', label: 'Gold Star', category: 'badges', kind: 'sticker', defaultW: 0.065, aspectRatio: 1, dataUrl: svgDataUrl(buildBadgeSvg('#FEF9C3', '#CA8A04', '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z" fill="#FACC15" stroke="#CA8A04" stroke-width="1.5"/>'))},
  {id: 'badge-heart', label: 'Blush Heart', category: 'badges', kind: 'sticker', defaultW: 0.065, aspectRatio: 1, dataUrl: svgDataUrl(buildBadgeSvg('#FCE7F3', '#DB2777', '<path d="M12 21s-7.5-4.5-9.5-9C.9 8.5 3.2 5 6.8 5c2 0 3.7 1.1 5.2 2.8C13.5 6.1 15.2 5 17.2 5 20.8 5 23.1 8.5 21.5 12c-2 4.5-9.5 9-9.5 9z" fill="#F472B6" stroke="#BE185D" stroke-width="1.2"/>'))},
  {id: 'badge-check', label: 'Done Check', category: 'badges', kind: 'sticker', defaultW: 0.065, aspectRatio: 1, dataUrl: svgDataUrl(buildBadgeSvg('#DCFCE7', '#16A34A', '<path d="M5 13l4 4L19 7" fill="none" stroke="#16A34A" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'))},
  {id: 'badge-sparkle', label: 'Key Idea', category: 'badges', kind: 'sticker', defaultW: 0.065, aspectRatio: 1, dataUrl: svgDataUrl(buildBadgeSvg('#EDE9FE', '#7C3AED', '<path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z" fill="#A78BFA"/>'))},
  {id: 'badge-splash-yellow', label: 'Highlighter Splash', category: 'badges', kind: 'sticker', defaultW: 0.18, aspectRatio: 180 / 48, dataUrl: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 48"><path d="M8,16 Q42,8 96,12 Q146,15 172,10 Q176,24 170,38 Q120,42 64,39 Q20,37 6,34 Q2,24 8,16 Z" fill="#FEFF6E" opacity="0.62"/></svg>`)},
  {id: 'badge-splash-pink', label: 'Pink Brush Stroke', category: 'badges', kind: 'sticker', defaultW: 0.18, aspectRatio: 180 / 48, dataUrl: svgDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 48"><path d="M6,18 Q54,6 108,13 Q152,18 174,12 Q178,26 168,39 Q116,44 58,36 Q18,32 4,34 Q1,25 6,18 Z" fill="#F9A8D4" opacity="0.58"/></svg>`)},
  {id: 'badge-pill-exam', label: 'EXAM Badge', category: 'badges', kind: 'sticker', defaultW: 0.125, aspectRatio: 140 / 44, dataUrl: svgDataUrl(buildBadgeSvg('#FEE2E2', '#DC2626', '<circle cx="12" cy="12" r="9" fill="#EF4444"/><path d="M12 7v6M12 16h.01" stroke="white" stroke-width="2.2" stroke-linecap="round"/>', 'EXAM'))},
  {id: 'badge-pill-highyield', label: 'HIGH YIELD', category: 'badges', kind: 'sticker', defaultW: 0.125, aspectRatio: 140 / 44, dataUrl: svgDataUrl(buildBadgeSvg('#FEF3C7', '#D97706', '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" fill="#F59E0B"/>', 'KEY'))},
  {id: 'badge-pill-revise', label: 'REVISE Badge', category: 'badges', kind: 'sticker', defaultW: 0.125, aspectRatio: 140 / 44, dataUrl: svgDataUrl(buildBadgeSvg('#DBEAFE', '#2563EB', '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 9M20 4v5h-5M20 12a8 8 0 0 1-13.7 5.6L4 15M4 20v-5h5" fill="none" stroke="#2563EB" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>', 'REVISE'))},
  {id: 'badge-pill-formula', label: 'FORMULA Badge', category: 'badges', kind: 'sticker', defaultW: 0.125, aspectRatio: 140 / 44, dataUrl: svgDataUrl(buildBadgeSvg('#DCFCE7', '#15803D', '<path d="M18 5H7l6 7-6 7h11" fill="none" stroke="#15803D" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>', 'FORMULA'))},
];
