const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

/**
 * Validates and normalizes user-supplied or imported URLs.
 * Allows only http:, https:, and mailto: schemes; blocks javascript:, data:,
 * vbscript:, file:, control characters, and whitespace smuggling.
 */
export function sanitizeSafeUrl(
  raw: string | undefined | null,
  options?: {autoHttps?: boolean}
): string | null {
  if (typeof raw !== 'string') return null;
  // Strip leading/trailing whitespace and reject any ASCII control chars inside
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;

  // Reject protocol-relative URLs unless explicitly normalized to https
  const candidate =
    options?.autoHttps && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
      ? `https://${trimmed.replace(/^\/+/, '')}`
      : trimmed;

  try {
    const parsed = new URL(candidate);
    if (!ALLOWED_PROTOCOLS.has(parsed.protocol.toLowerCase())) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Safe JSON reviver that strips prototype-pollution keys from imported JSON.
 */
export function safeJsonReviver(_key: string, value: unknown): unknown {
  if (
    _key === '__proto__' ||
    _key === 'constructor' ||
    _key === 'prototype'
  ) {
    return undefined;
  }
  return value;
}

/**
 * Strips characters that could break out of a quoted CSS font-family name.
 */
export function sanitizeCssFontName(name: string): string {
  return String(name ?? '')
    .replace(/["'\\;{}<>\r\n\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 80);
}
