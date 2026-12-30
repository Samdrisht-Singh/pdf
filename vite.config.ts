import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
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
  // Resolve manifest paths relative to the deployed base (e.g. '/pdf/' on GitHub Pages,
  // './' on generic static deploys, '/' on root domains) so start_url, scope, and icons
  // always stay inside the Service Worker's scope and never 404 on subpaths.
  const manifestBase = base === './' ? './' : base;
  const iconPrefix = manifestBase === './' ? '' : manifestBase;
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
  const buildId = `${appVersion}-${buildDateIso.replace(/[^0-9]/g, '').slice(0, 14)}-${crypto
    .randomBytes(4)
    .toString('hex')}`;
  const versionManifestJson = JSON.stringify(
    {
      version: appVersion,
      buildDate: buildDateIso,
      buildId,
    },
    null,
    2
  );

  return {
    base,
    define: {
      __APP_BUILD_DATE__: JSON.stringify(buildDateIso),
      __APP_BUILD_ID__: JSON.stringify(buildId),
      __APP_VERSION__: JSON.stringify(appVersion),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'emit-version-manifest',
        generateBundle() {
          this.emitFile({
            type: 'asset',
            fileName: 'version.json',
            source: versionManifestJson,
          });
        },
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const url = (req.url || '').split('?')[0];
            if (url === '/version.json' || url.endsWith('/version.json')) {
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
              res.end(versionManifestJson);
              return;
            }
            next();
          });
        },
      },
      {
        name: 'inject-offline-csp-meta',
        apply: 'build',
        transformIndexHtml(html: string) {
          const csp = [
            "default-src 'self'",
            "script-src 'self' 'wasm-unsafe-eval' blob:",
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data: blob:",
            "font-src 'self' data: blob:",
            "media-src 'self' data: blob:",
            "connect-src 'self' data: blob: https://api.gumroad.com",
            "worker-src 'self' blob:",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
          ].join('; ');
          return html.replace(
            '<meta name="referrer" content="no-referrer" />',
            `<meta name="referrer" content="no-referrer" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`
          );
        },
      },
      VitePWA({
        registerType: 'prompt',
        // Icons are matched by globPatterns below; keep empty to avoid duplicate precache entries.
        includeAssets: [],
        // PERMANENT APP IDENTITY — DO NOT CHANGE without a migration note in PROGRESS.md.
        // Uses the deployed base ('./' on generic deploys, '/pdf/' on GitHub Pages) so
        // id, start_url, scope, and icons always match the Service Worker scope and remain
        // installable on both root domains and subpaths without treating updates as a new app.
        manifest: {
          id: manifestBase,
          name: 'FolioForge — Offline PDF Studio',
          short_name: 'FolioForge',
          description:
            'Zero-cost, offline-first PDF reader, page organizer, and image-to-PDF studio.',
          theme_color: '#162032',
          background_color: '#ECEEF2',
          display: 'standalone',
          start_url: manifestBase,
          scope: manifestBase,
          categories: ['education', 'productivity', 'utilities'],
          file_handlers: [
            {
              action: manifestBase,
              accept: {
                'application/pdf': ['.pdf'],
                'application/x-folioforge-studypack': ['.folio'],
              },
            },
          ],
          icons: [
            {
              src: `${iconPrefix}pwa-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${iconPrefix}pwa-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${iconPrefix}pwa-maskable-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          skipWaiting: false,
          clientsClaim: false,
          // Precache full offline runtime: app shell, self-hosted Latin/Devanagari/Gurmukhi fonts,
          // PDF.js worker + 168 cMaps + 14 standard fonts, Tesseract worker + 3 WASM cores +
          // eng/hin OCR models, and offline dictionary packs + manifest.
          globPatterns: [
            '**/*.{js,mjs,css,html,ico,png,svg,woff,woff2,bcmap,pfb,ttf,otf,wasm,gz,json}',
          ],
          globIgnores: [
            'assets/aistudio/**',
            '404.html',
            'version.json',
            'pwa-192x192.png',
            'pwa-512x512.png',
            'pwa-maskable-512x512.png',
            'handwriting/**',
            'assets/*.woff',
            'assets/KaTeX_*.ttf',
            'assets/nanum-pen-script-[0-9]*.woff2',
          ],
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/\/sw\.js$/, /\/registerSW\.js$/, /\/workbox-/, /\/version\.json$/],
          // Raise cache ceiling to 12 MiB so large worker/WASM/dictionary files are never skipped.
          maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              urlPattern: ({url}) =>
                /(?:^|\/)(?:tesseract\/(?:core|lang)\/|dictionary\/[^/]+\.gz$|pdfjs\/(?:cmaps|standard_fonts|pdf\.worker\.min\.mjs)|assets\/nanum-pen-script-\d+-)/i.test(
                  url.pathname
                ),
              handler: 'CacheFirst',
              options: {
                cacheName: 'folioforge-vendor-assets-v1',
                expiration: {
                  maxEntries: 400,
                  maxAgeSeconds: 60 * 60 * 24 * 180,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({url}) => /(?:^|\/)vault\/assets\/.+\.webp$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'folioforge-vault-assets-v1',
                expiration: {
                  maxEntries: 600,
                  maxAgeSeconds: 60 * 60 * 24 * 180,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/(sw\.js|registerSW\.js|workbox-[^/]+\.js|version\.json)$/i,
              handler: 'NetworkOnly',
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      {
        name: 'pwa-cache-control-headers',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const url = (req.url || '').split('?')[0];
            if (
              url === '/' ||
              url === '/index.html' ||
              url === '/sw.js' ||
              url === '/registerSW.js' ||
              url === '/manifest.webmanifest' ||
              url === '/version.json'
            ) {
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            } else if (/^\/assets\/.+-[a-zA-Z0-9_-]{6,}\.(js|css|woff2?|png|svg)$/i.test(url)) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            }
            next();
          });
        },
        configurePreviewServer(server) {
          server.middlewares.use((req, res, next) => {
            const url = (req.url || '').split('?')[0];
            if (
              url === '/' ||
              url === '/index.html' ||
              url === '/sw.js' ||
              url === '/registerSW.js' ||
              url === '/manifest.webmanifest' ||
              url === '/version.json'
            ) {
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            } else if (/^\/assets\/.+-[a-zA-Z0-9_-]{6,}\.(js|css|woff2?|png|svg)$/i.test(url)) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            }
            next();
          });
        },
      },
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
    build: {
      chunkSizeWarningLimit: 2000,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-office',
                test: /node_modules[\\/](xlsx|docx|pptxgenjs|mammoth|jszip)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-pdf',
                test: /node_modules[\\/](@cantoo[\\/]pdf-lib|fontkit|pdfjs-dist)[\\/]/,
                priority: 25,
              },
              {
                name: 'vendor-ocr',
                test: /node_modules[\\/](tesseract\.js|@tesseract\.js-data)[\\/]/,
                priority: 20,
              },
              {
                name: 'vendor-math',
                test: /node_modules[\\/](katex|marked|diff)[\\/]/,
                priority: 15,
              },
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|lucide-react|motion|scheduler)[\\/]/,
                priority: 10,
              },
            ],
          },
        },
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
