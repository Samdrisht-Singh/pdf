# Aesthetic Study Fonts (Offline Drop-In Folder)

FolioForge pre-registers the 8 aesthetic study font presets in the existing Font Manager with crisp bundled offline fallbacks so they work immediately with **zero external CDN requests**.

To replace a fallback with your own licensed local font file, copy the file into `public/fonts/study/` using the filename below and add that filename to `"available"` in `manifest.json`:

| Font Preset | Expected Filename | Style | Offline Bundled Fallback |
| --- | --- | --- | --- |
| Kathen | `kathen.woff2` (or `.ttf`/`.otf`) | Bold Handwritten / Script | Caveat (Bold) |
| Mithiara | `mithiara.woff2` (or `.ttf`/`.otf`) | Bold Handwritten / Script | Homemade Apple |
| made gentle | `made-gentle.woff2` (or `.ttf`/`.otf`) | Bold Soft Display Script | Baloo Paaji 2 (Bold) |
| HappyDownloads Handwritten | `happydownloads-handwritten.woff2` | Neat Handwritten | Handlee |
| HappyDownloads Neat | `happydownloads-neat.woff2` | Clean Neat Print | Patrick Hand |
| Chicken Pie | `chicken-pie.woff2` | Cute Rounded Handwritten | Indie Flower |
| Sunflower | `sunflower.woff2` | Cheerful Study Script | Covered By Your Grace |
| FARMHOUSE | `farmhouse.woff2` | Display / Block Headings | Architects Daughter / Plus Jakarta Sans (Bold) |

You can also import any `.ttf`, `.otf`, `.woff`, or `.woff2` file at any time directly inside the app via **Font & Text Style → Import files** (persisted offline in IndexedDB).
