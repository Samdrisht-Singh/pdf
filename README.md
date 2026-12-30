# FolioForge — Offline PDF Studio

**FolioForge** is a privacy-first, offline-first PDF reader, annotator, study notebook studio, document converter, and installable Progressive Web App (PWA) built with React, TypeScript, Vite, Tailwind CSS, and IndexedDB.

Your PDFs, highlights, stylus ink, notebooks, and backups **never leave your device**. There is no document server, no account required, and zero cloud lock-in.

---

## Table of Contents

- [Core Highlights](#core-highlights)
- [Free vs. Pro Feature Split](#free-vs-pro-feature-split)
- [Privacy & Offline Architecture](#privacy--offline-architecture)
- [Keyboard Shortcuts](#keyboard-shortcuts)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started Locally](#getting-started-locally)
- [Licensing Setup (Gumroad + Offline VIP Keys)](#licensing-setup-gumroad--offline-vip-keys)
- [Building & Deploying (GitHub Pages / Static Hosts)](#building--deploying-github-pages--static-hosts)
- [Optional Scripts & Tools](#optional-scripts--tools)
- [Troubleshooting & FAQ](#troubleshooting--faq)

---

## Core Highlights

### 1. PDF Reading & Focus
- Multi-tab PDF workspace with persistent session restore and reopen-closed-tab (`Alt+Shift+T`).
- **Page View** and **Notebook View** toggle (`Alt+B`) with continuous or single-page layouts, zoom presets, fit-to-width (`Ctrl+0`), and Split Screen with optional synchronized scrolling.
- Distraction-free **Focus Mode** (`Shift+F`) with reading aids, ruler, **Read Aloud**, built-in offline **Dictionary** (`Alt+D`, English + WordNet data), **Bookmarks**, and **Laser Pointer** (`L`).
- Installable **PWA** with `.pdf` and `.folio` study pack file handlers and automatic offline asset precaching.

### 2. Annotations, Stylus Ink & Editing
- **Select (`V`)**, **Highlighter (`H`)** with customizable color palettes and toolbar dots, **Underline**, **Strikethrough**, **Sticky Notes**, shapes/lines, and **Region Snip**.
- Pressure-aware **Stylus & Pen Ink (`P`)** mode with ink visibility toggle, handwriting settings, floating **Handwriting Write Box**, and optional on-device **TrOCR** handwriting pack fallback to local Tesseract.
- **Edit Text & Insert**: Add/edit text (`T`), **Font Picker** (`Alt+Shift+F`) with bundled handwriting, Devanagari (`Noto Sans Devanagari`), and Gurmukhi (`Noto Sans Gurmukhi`) fonts, **Insert Picture** (`Alt+I`) with picture formatting, **Insert Table** (`Alt+T`) with multi-cell selection and formula support, **Fill & Sign**, undo/redo (`Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y`), and page rotation.
- **Tool Finder (`Ctrl+K`)**: Instant offline fuzzy search across FolioForge tools supporting both **English and Hinglish** queries.

### 3. Notebooks & Customization Studio
- Create blank or themed **Study Notebook PDFs** from the **Notebooks Shelf** or **New Notebook PDF** modal.
- Distinct paper patterns: **Ruled**, **Dotted**, **Grid**, **Plain**, **Cornell** (header, cue column, notes body, and summary band), and **Two-column**, plus school copy, double-line, and four-line layouts.
- **41 study templates** (6 free starter layouts + 35 specialized Pro layouts).
- **Notebook Customization Studio (Pro)**: 12 Studio presets, spiral/ring/leather bindings, page borders, paper/margin adjustments, custom font imports (`.ttf`, `.otf`, `.woff`, `.woff2`), and the **Indian Register & Stamps Designer** (millimeter ruling).
- Export and import portable **`.folio` Study Packs** and organize books in workbook folders.

### 4. PDF Tools, Conversion & Offline OCR
- **Organise Pages**: Reorder, rotate, duplicate, insert blank pages, and safely delete pages with automatic checkpoints.
- **Document Scanner & Images to PDF**: Turn camera captures or photos into clean multi-page PDFs with quality and page-size controls.
- **Office & Note Conversion Suite (Pro)**: Convert PDF ↔ **Word (`.docx`)**, **Excel (`.xlsx`)**, **PowerPoint (`.pptx`)**, **HTML**, **Markdown**, and **plain text** offline, plus print-ready PDF exports with **Cover Page & TOC** and **Obsidian-ready `.md`** note exports.
- **Offline OCR & Lasso → OCR (Pro)**: Bundled **English (`eng`)** and **Hindi Devanagari (`hin`)** Tesseract models for full-page searchable OCR and circle-to-OCR with zero uploads.
- **PDF Security, Repair & Comparison Toolkit (Pro)**: Password encrypt/unlock, permanent visual redaction, lossless & raster compression, text-safe grayscale, side-by-side text/pixel comparison, damaged PDF repair, and embedded JPEG extraction.

### 5. Exam OS, Active Recall & Visual Studios
- **Study Notes** with slash (`/`) block menu, **Quick Capture (`Alt+N`)**, **Park a Doubt (`D`)**, and **Image Occlusion**.
- **Exam Power Tools & Revision OS (Pro)**:
  - 1-click **Cheat Sheet** generator & **Global Offline Search**
  - **1 / 3 / 7 / 21-day Spaced Repetition**, **Flashcards**, and **Due Today** queue
  - One-click **Revision Slides** with laser pointer (`Space` for next slide)
  - **Infinite Canvas** whiteboard, **Diagram Studio**, and **Chart Studio**
- **Study Asset Vault**: Built-in subject diagrams, schematics, and stickers (**10 starter items free forever**; full **564-item** pack + custom pack import/export in Pro).

### 6. Safety, Backups & Working Copies
- **Working Copy** system (`Original copy` vs. `My copy`) with snapshots and side-by-side change tracking (`ChangesPanel`).
- **Safety Vault** folder mirroring and local backups — **free forever**.
- Non-destructive licensing: downgrading or losing a license key never deletes or locks your saved PDFs, annotations, or notebooks.
- **Customizable UI**: Drag/reorder/hide toolbar items via **Customize Toolbars**, light/dark mode, and **Customizable Keyboard Shortcuts** with presets and JSON import/export.

---

## Free vs. Pro Feature Split

FolioForge uses a one-time, zero-backend unlock model defined in [`src/config/license.ts`](src/config/license.ts).

| Area | Free Forever | FolioForge Pro (One-Time Unlock) |
| --- | --- | --- |
| **Core PDF Reader & Workspace** | Multi-tab reading, zoom, split screen, Focus Mode, bookmarks, Read Aloud, offline Dictionary, Laser Pointer | Included |
| **Annotations, Stylus & Editing** | Highlights, underlines, sticky notes, shapes, stylus ink, text boxes, images, tables, Fill & Sign, Undo/Redo | Included |
| **Page Organizer & Scanner** | Organise Pages, Document Scanner, Images to PDF, Blank PDFs | Included |
| **Safety & Local Backups** | IndexedDB storage, Working Copy snapshots, local backup, Safety Vault folder mirroring | Included |
| **Study Templates** | **6 starter templates**: `cornell`, `outline`, `qa`, `twocolumn`, `formulasheet`, `kwl` | All **41** templates (35 specialized layouts unlocked) |
| **Study Asset Vault** | First **10** built-in starter items | Full **564-item** pack + custom pack import/export |
| **Office & Note Conversion** | Basic PDF export/download/print | **Convert Suite (`office-convert`)**: PDF ↔ DOCX/XLSX/PPTX/HTML/MD/TXT, Print-ready Cover & TOC, Obsidian `.md` |
| **OCR & Lasso → OCR** | — | **Offline OCR (`offline-ocr`)**: Full-page `eng` + `hin` OCR & Lasso → Text Box / Note |
| **Security, Repair & Compare** | — | **PDF Toolkit (`pdf-toolkit`)**: Encrypt/unlock, redaction, compress, grayscale, compare, repair, JPEG extract |
| **Notebook Studio & Fonts** | Standard paper styles & bundled fonts | **Studio & Templates (`notebook-studio`)**: 12 Studio presets, bindings/borders, custom `.ttf/.otf/.woff/.woff2` imports, Indian Register & Stamps Designer |
| **Exam OS & Infinite Canvas** | Study Notes, Quick Capture, Park a Doubt | **Exam OS (`exam-os`)**: Cheat Sheet, Global Search, 1/3/7/21-day Spaced Repetition, Flashcards, Due Today, Revision Slides, Infinite Canvas, Diagram & Chart Studios |

---

## Privacy & Offline Architecture

- **Zero document uploads:** PDFs, highlights, stylus strokes, annotations, study notebooks, and backups live strictly in your browser's local **IndexedDB** (`idb`).
- **Strict Content Security Policy (CSP):** Production builds inject an offline-first CSP in `vite.config.ts`:
  - `default-src 'self'`
  - `script-src 'self' 'wasm-unsafe-eval' blob:`
  - `style-src 'self' 'unsafe-inline'`
  - `img-src 'self' data: blob:`
  - `font-src 'self' data: blob:`
  - `media-src 'self' data: blob:`
  - `connect-src 'self' data: blob: https://api.gumroad.com`
  - `worker-src 'self' blob:`
- **Only optional outbound call:** When you activate a **Gumroad** license key, only the key and product ID are sent to `api.gumroad.com` for verification. The result is cached locally and silently re-checked online after 7 days.
- **Offline VIP / Gift keys:** Checked locally using **SHA-256** hashes with zero network requests.
- **Zero CDN fallbacks:** A Vite build plugin strips Tesseract CDN URLs so OCR runs strictly from local bundled models.
- **Service Worker precaching:** `vite-plugin-pwa` caches the app shell, fonts, PDF.js worker/cMaps/standard fonts, Tesseract WASM cores & `eng`/`hin` models, dictionary packs, and runtime-caches vault assets (`.webp`) for reliable offline use.

---

## Keyboard Shortcuts

Every shortcut below is customizable in **Settings → Keyboard Shortcuts** or from **More → Shortcuts** (shortcut: `?`), with conflict detection, presets (**FolioForge Default**, **Word / Office Style**, **Minimal / Safe Typing**), and JSON import/export.

### Tabs & Windows
| Action | Default |
| --- | --- |
| Close current PDF tab | `Alt+W` |
| Reopen last closed PDF tab | `Alt+Shift+T` |
| Open Settings & Preferences | `Ctrl+,` |
| Save / Download active edited PDF | `Ctrl+S` |

### Navigation & View
| Action | Default |
| --- | --- |
| Find a tool (English + Hinglish) | `Ctrl+K` |
| Open Keyboard Shortcuts dialog | `?` |
| Find text in active PDF | `Ctrl+F` |
| Toggle distraction-free Focus Mode | `Shift+F` |
| Toggle Page view / Notebook view | `Alt+B` |
| Zoom in / Zoom out / Fit Width | `Ctrl+=` / `Ctrl+-` / `Ctrl+0` |
| Previous / Next page | `ArrowLeft` / `ArrowRight` |

### Editing & History
| Action | Default |
| --- | --- |
| Undo | `Ctrl+Z` |
| Redo (primary / alternate) | `Ctrl+Shift+Z` / `Ctrl+Y` |
| Open Font & Text Style dialog | `Alt+Shift+F` |

### Insert & Tools
| Action | Default |
| --- | --- |
| Select / Pointer tool | `V` |
| Highlighter tool | `H` |
| Add / Edit Text tool | `T` |
| Stylus & Pen ink mode | `P` |
| Insert Picture dialog | `Alt+I` |
| Insert Table picker | `Alt+T` |

### Study & Active Recall
| Action | Default |
| --- | --- |
| Look up word in Dictionary (Meaning) | `Alt+D` |
| Quick Capture note or doubt | `Alt+N` |
| Park a Doubt on current page | `D` |
| Toggle Laser Pointer | `L` |

### Built-in Editor & Pointer Gestures (Always On)
- `Esc` — Close modal, exit tool, or cancel snip
- `Middle-Click` — Close a tab directly from the tab strip
- `Ctrl+A` — Select all text on page (Edit Text) or all table cells
- `Shift+Arrows` — Extend multi-cell selection in tables or multi-line text
- `Delete` — Remove selected sticky note, sticker, arrow, unlocked image, or text
- `Ctrl+C` / `Ctrl+V` / `Ctrl+D` — Copy / paste / duplicate selected elements (or paste Excel/Word tables & images)
- `Arrows` — Nudge selected element (`Shift` for larger step)
- `Space` — Next slide inside Revision Slides
- `/` — Open Slash block menu inside Study Notes

---

## Tech Stack

- **UI & Build:** React 19, TypeScript 7, Vite 8, Tailwind CSS v4, `lucide-react`, `motion`
- **Offline Storage & PWA:** IndexedDB (`idb`), `vite-plugin-pwa` (Workbox)
- **PDF Rendering & Editing:** `pdfjs-dist`, `@cantoo/pdf-lib`, `fontkit`
- **OCR & Handwriting:** `tesseract.js` (`@tesseract.js-data/eng`, `@tesseract.js-data/hin`), optional `@huggingface/transformers` TrOCR pack
- **Office & Formatting:** `docx`, `mammoth`, `xlsx`, `pptxgenjs`, `jszip`, `marked`, `katex`, `diff`
- **Bundled Offline Fonts:** `@fontsource/plus-jakarta-sans`, `public-sans`, `jetbrains-mono`, `noto-sans-devanagari`, `noto-sans-gurmukhi`, plus handwriting fonts (`caveat`, `kalam`, `patrick-hand`, `handlee`, `indie-flower`, `architects-daughter`, `gloria-hallelujah`, `covered-by-your-grace`, `homemade-apple`, `nanum-pen-script`, `reenie-beanie`, `shadows-into-light`, `baloo-paaji-2`)

---

## Project Structure

```text
.
├── .github/workflows/deploy.yml   # GitHub Pages CI/CD build & deploy
├── public/                        # PWA icons, static offline assets
├── scripts/                       # Maintenance, dictionary, VIP key & test scripts
│   ├── build-dictionary.ts        # Builds offline dictionary packs
│   ├── fetch-handwriting-pack.mjs # Optional deploy-time TrOCR pack bundler
│   └── generate-vip-key.mjs       # Generates offline VIP key + SHA-256 hash
├── src/
│   ├── components/                # UI panels, modals, studios, reader & notebook views
│   ├── config/license.ts          # Free vs. Pro split, Gumroad & VIP hash config
│   ├── context/                   # App contexts (e.g. LicenseContext)
│   └── engines/                   # Pure client-side PDF, OCR, convert, study & storage engines
├── DEBUGGING.md                   # Quick guide for local Free/Pro license testing
├── metadata.json                  # App metadata
├── package.json                   # Dependencies and npm scripts
└── vite.config.ts                 # Subpath base resolution, offline CSP & PWA config
```

---

## Getting Started Locally

### Prerequisites
- Node.js 20+ (or Bun for matching CI installs)

### Install & Run
```bash
npm install
npm run dev
```
The dev server starts on **port 3000** (`vite --port=3000 --host=0.0.0.0`).

### Available Scripts
| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local Vite development server on port 3000 |
| `npm run build` | Build production assets into `dist/` (with offline CSP & PWA service worker) |
| `npm run preview` | Preview the production `dist/` bundle locally |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run clean` | Remove `dist/` and `server.js` |
| `npm run build:dictionary` | Rebuild offline dictionary packs via `scripts/build-dictionary.ts` |

### Testing Free vs. Pro Locally
See [`DEBUGGING.md`](DEBUGGING.md) for the complete 3-line workflow:
- Set `VITE_DEV_PRO=true` in `.env.local` to unlock all Pro features during local dev, **or**
- In `npm run dev`, open DevTools Console and call `window.__folioDebug.setTier('free' | 'pro' | 'vip')` (or use the dev-only toggle inside **Files → Settings → FolioForge Pro**). This helper is dead-code-eliminated from production builds.

---

## Licensing Setup (Gumroad + Offline VIP Keys)

Before publishing a commercial build, update [`src/config/license.ts`](src/config/license.ts):

1. **Gumroad Product Values:**
   - Replace `GUMROAD_PRODUCT_ID` (`'YOUR_GUMROAD_PRODUCT_ID'`) with your real Gumroad product ID.
   - Replace `CHECKOUT_URL` (`'https://gumroad.com/l/YOUR_PRODUCT_SLUG'`) with your HTTPS Gumroad product link.
2. **Offline VIP / Gift Keys (optional):**
   ```bash
   node scripts/generate-vip-key.mjs
   ```
   - This prints a plaintext key (`FF-VIP-XXXX-XXXX`) and its **SHA-256 hash**.
   - Paste **only the SHA-256 hash** into `GIFT_KEY_HASHES` in `src/config/license.ts`. Never commit plaintext gift keys.
   - To revoke a key later, remove its hash from `GIFT_KEY_HASHES` and redeploy.

---

## Building & Deploying (GitHub Pages / Static Hosts)

FolioForge is a pure static SPA — it needs no backend server.

### GitHub Pages (Included Workflow)
Push to `main` or manually run **Deploy to GitHub Pages** (`.github/workflows/deploy.yml`). The workflow:
1. Installs dependencies with Bun and runs `bun run build`.
2. Optionally bundles the self-hosted TrOCR handwriting pack into `dist/handwriting/` via `node scripts/fetch-handwriting-pack.mjs --out dist/handwriting` (with safe fallback to local Tesseract if download fails).
3. Uploads and deploys `dist/` to GitHub Pages.

`vite.config.ts` automatically detects `GITHUB_REPOSITORY` in GitHub Actions and resolves the base path (e.g., `/pdf/` for project pages or `/` for `<user>.github.io`).

### Other Static Hosts (Netlify, Cloudflare Pages, Vercel, local server)
- Build with `npm run build` and publish `dist/`.
- To deploy under a custom subpath, set `VITE_BASE_PATH`:
  ```bash
  VITE_BASE_PATH=/my-subpath/ npm run build
  ```
- When `VITE_BASE_PATH` is omitted locally, FolioForge defaults to `./` relative paths so preview and generic static folders work out of the box.

---

## Optional Scripts & Tools

- `scripts/generate-vip-key.mjs` — Generate offline VIP/Gift keys and SHA-256 hashes.
- `scripts/fetch-handwriting-pack.mjs` — Download optional self-hosted TrOCR handwriting model files into `dist/handwriting`.
- `scripts/build-dictionary.ts` — Rebuild compressed offline dictionary packs from `scripts/dictionary-sources`.
- `scripts/test-*.ts` — Targeted checks covering reflow, templates, OCR, shortcuts, working copies, and study workflows.

---

## Troubleshooting & FAQ

**I updated the app, but I still see an older version or connection banner.**
- When an updated Service Worker is ready, FolioForge shows an **Update Ready** banner — click it to refresh cleanly to the latest cached build. You can also check **Files → Status** or trigger a hard reload.

**My tabs or open PDF disappeared after closing the browser.**
- Press `Alt+Shift+T` to reopen the last closed tab, or open **Files → Recent** / **Library** to restore saved documents from IndexedDB.

**How do I make sure my notes are backed up safely?**
- Use **Files → Settings** to configure **Safety Vault** folder mirroring and run local backups. Working Copy checkpoints (`Original copy` vs. `My copy`) keep snapshots inside IndexedDB even before exporting.

**Can I customize which tools show up on the top bar?**
- Open **More → Customize Toolbars** to reorder, pin, or hide controls, and press `Ctrl+K` anytime to launch any tool by English or Hinglish name.

**Where is the in-app User Guide?**
- Open **More → User Guide**, **Files → Settings → User Guide**, or click **User Guide** inside the **Keyboard Shortcuts (`?`)** or **Tool Finder (`Ctrl+K`)** dialogs.
