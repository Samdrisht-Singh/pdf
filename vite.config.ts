import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function normalizeBasePath(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === './' || trimmed === '.') return './';
  if (trimmed === '/') return '/';
  const withoutSlashes = trimmed.replace(/^\/+|\/+$/g, '');
  return withoutSlashes ? `/${withoutSlashes}/` : '/';
}

function resolveBasePath(): string {
  const explicit = process.env.VITE_BASE_PATH ?? process.env.BASE_PATH;
  if (explicit && explicit.trim().length > 0) {
    return normalizeBasePath(explicit);
  }
  // Auto-detect GitHub Pages subpath when built in GitHub Actions
  if (process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REPOSITORY) {
    const [owner = '', repo = ''] = process.env.GITHUB_REPOSITORY.split('/');
    if (repo) {
      if (repo.toLowerCase() === `${owner.toLowerCase()}.github.io`) {
        return '/';
      }
      return `/${repo}/`;
    }
  }
  // Relative default so local dev, preview, and generic static folders work out of the box
  return './';
}

export default defineConfig(() => {
  const base = resolveBasePath();
  const pwaAssetPrefix = base === './' ? '' : base;
  let appVersion = '1.0.0';
  try {
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')
    ) as {version?: string};
    if (pkg.version) appVersion = pkg.version;
  } catch {
    // keep default version
  }
  const buildDateIso = new Date().toISOString();

  return {
    base,
    define: {
      __APP_BUILD_DATE__: JSON.stringify(buildDateIso),
      __APP_VERSION__: JSON.stringify(appVersion),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: base,
          name: 'FolioForge — Offline PDF Studio',
          short_name: 'FolioForge',
          description:
            'Zero-cost, offline-first PDF reader, page organizer, and image-to-PDF studio.',
          theme_color: '#162032',
          background_color: '#ECEEF2',
          display: 'standalone',
          start_url: base,
          scope: base,
          categories: ['education', 'productivity', 'utilities'],
          file_handlers: [
            {
              action: base,
              accept: {
                'application/pdf': ['.pdf'],
                'application/x-folioforge-studypack': ['.folio'],
              },
            },
          ],
          icons: [
            {
              src: `${pwaAssetPrefix}pwa-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${pwaAssetPrefix}pwa-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${pwaAssetPrefix}pwa-maskable-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // Precache every app asset, self-hosted font (incl. Devanagari & Gurmukhi),
          // PDF.js worker/cMaps, Tesseract OCR models, and offline dictionary packs/manifest.
          globPatterns: [
            '**/*.{js,mjs,css,html,ico,png,svg,woff,woff2,bcmap,pfb,ttf,otf,wasm,gz,json}',
          ],
          globIgnores: ['assets/aistudio/**', '404.html'],
          navigateFallback: base === './' ? 'index.html' : `${base}index.html`,
          // Raise cache ceiling to 12 MiB so large worker/WASM/model files are never skipped.
          maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
          cleanupOutdatedCaches: true,
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      {
        name: 'strip-tesseract-cdn-fallbacks',
        enforce: 'pre',
        transform(code: string, id: string) {
          if (!id.includes('tesseract.js')) return null;
          if (!code.includes('cdn.jsdelivr.net')) return null;
          return {
            code: code.replaceAll('https://cdn.jsdelivr.net/npm/', './tesseract/local-only/'),
            map: null,
          };
        },
      },
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
