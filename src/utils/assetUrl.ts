/**
 * Resolves a static asset path (e.g. `pdfjs/pdf.worker.min.mjs`, `tesseract/lang`,
 * `fonts/noto-sans-devanagari-regular.woff`) cleanly across:
 * - GitHub Pages project subpaths (`https://<user>.github.io/<repo>/...`)
 * - Root origins (`https://<user>.github.io/...` or custom domains)
 * - Relative `./` static bundles & Node test environments
 */
export function resolveAppAssetUrl(
  relativePath: string,
  options?: {
    baseUrl?: string;
    origin?: string;
    documentBaseUri?: string;
  }
): string {
  const cleanRel = relativePath.replace(/^\/+/, '');
  const rawBase =
    options?.baseUrl ??
    ((import.meta as unknown as {env?: {BASE_URL?: string}}).env?.BASE_URL ??
      './');

  const normalizedBase =
    rawBase && rawBase !== './'
      ? rawBase.endsWith('/')
        ? rawBase
        : `${rawBase}/`
      : './';

  // Explicit subpath/root base (e.g. '/folioforge/' or '/'): anchor to origin so
  // URLs work identically even if the page was opened without a trailing slash.
  if (normalizedBase.startsWith('/')) {
    const origin =
      options?.origin ??
      (typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : typeof document !== 'undefined' && document.baseURI
          ? new URL(document.baseURI).origin
          : 'http://localhost');
    return new URL(`${normalizedBase}${cleanRel}`, origin).toString();
  }

  // Relative './' base fallback
  const docBase =
    options?.documentBaseUri ??
    (typeof document !== 'undefined' && document.baseURI
      ? document.baseURI
      : typeof window !== 'undefined' && window.location?.href
        ? new URL('./', window.location.href).href
        : null);

  if (docBase) {
    return new URL(cleanRel, docBase).toString();
  }
  return `./${cleanRel}`;
}
