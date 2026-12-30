# FolioForge

**An offline-first PDF and study workspace for students.**

FolioForge brings PDF reading, annotation, note-making, notebook creation and active-recall study tools into an installable web app. It is designed to keep everyday study work close to the device instead of requiring a cloud account or a recurring subscription.

- **Try the app:** https://samdrisht-singh.github.io/pdf/
- **Source code:** https://github.com/Samdrisht-Singh/pdf

## What you can do

### Read and work with PDFs
- Open PDFs in a multi-document workspace with page navigation, thumbnails, bookmarks and reading-position restoration.
- Highlight, underline, strike through, add text, shapes, sticky notes, comments, images, signatures and stylus drawings.
- Organise documents into folders and work on editable copies while preserving originals.
- Review edits in a change history and create or restore snapshots.
- Use split-screen reading, reading ruler, spotlight, laser pointer and other focus tools.

### Make notes and notebooks
- Create notebooks from blank, ruled, grid, dot-grid and study-oriented page layouts.
- Use structured note blocks, tables, formulas, code blocks, callouts, checklists, charts and diagrams.
- Start from study templates such as Cornell notes, mind maps, comparison sheets, revision planners and formula sheets.
- Export notes and notebook pages as PDFs.

### Study and revise
- Use active-recall activities, highlight-based flashcards, image occlusion and draw-to-recall.
- Organise revision with spaced reminders and a mistake notebook.
- Build printable revision material and exam countdown plans.
- Use read-aloud, dictionary, focus sessions and ambient sound tools where supported by the browser/device.

### Organise and protect your work
- Save working copies and snapshots in browser storage.
- Export and import FolioForge study packs (`.folio`).
- Use the Safety Vault and optional local-folder backup workflows where supported.
- Install FolioForge as a Progressive Web App (PWA) on compatible browsers.

> The feature set is evolving. Browser capabilities, device support and the current deployed build can affect which tools are available.

## Offline use and your data

FolioForge is built as an offline-first application. Its PWA configuration precaches the application shell and bundled resources so supported workflows can continue after the app has been loaded and installed.

Documents and study data are stored locally in the browser's storage for the relevant site. This means:

- Your files are not automatically backed up to a FolioForge cloud account.
- Browser storage is not a substitute for an independent backup.
- Clearing site data, resetting a browser profile or losing a device can remove locally stored work.
- Export important PDFs, notebooks or `.folio` packs regularly and keep a separate copy.
- Some browser APIs and device features behave differently across Chrome, Edge, Firefox and Safari.

Core reading, annotation, notebook and revision workflows are designed around local processing. Any optional online or AI-connected functionality should be treated separately: check its in-app explanation and provider requirements before sending sensitive material.

## Getting started

1. Open the [FolioForge web app](https://samdrisht-singh.github.io/pdf/).
2. Load a PDF or create a notebook.
3. Use the toolbar, side panels and **Find a tool** search to discover workflows.
4. Install the PWA from your browser's install option if you want an app-like experience.
5. Export backups of important work.

## Development

### Requirements
- [Bun](https://bun.sh/) (recommended; the repository includes `bun.lock`)
- A current Node.js-compatible environment for the Vite toolchain

### Run locally

```bash
bun install
bun run dev
```

Vite starts the development server on port `3000`.

### Build and type-check

```bash
bun run build
bun run lint
```

The `lint` script runs the TypeScript compiler with `--noEmit`.

### Deployment

The project uses Vite and `vite-plugin-pwa`. The Vite configuration detects GitHub Pages repository subpaths in GitHub Actions and configures the PWA manifest and service-worker scope accordingly.

## Technology

- React and TypeScript
- Vite
- Tailwind CSS
- IndexedDB for local application data
- PDF.js and PDF libraries for document workflows
- Tesseract.js for bundled OCR resources
- vite-plugin-pwa for installability and offline asset caching

## Feedback and bug reports

Found a bug or have a focused improvement request? [Open a GitHub issue](https://github.com/Samdrisht-Singh/pdf/issues).

When reporting a problem, include:
- Browser and version
- Operating system and device type
- Steps to reproduce
- What you expected and what happened
- Console errors or a screenshot, if relevant

Do not attach private documents or sensitive personal information to public issues.

## Project status and licensing

The repository contains a development progress log in [PROGRESS.md](./PROGRESS.md). It is an engineering log, not a guarantee that every listed workflow is available in every deployed build.

No repository-level open-source license is currently declared. Until a `LICENSE` file is added, do not assume that the source code is licensed for reuse, redistribution or commercial modification.

---

**FolioForge — Zero Cloud. Zero Subscriptions. Pure Focus.**
