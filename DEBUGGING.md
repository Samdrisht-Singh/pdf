# FolioForge Licensing — Quick Debugging Guide

1. **Test Free vs. Pro locally:** Run `npm run dev`, open DevTools Console, and call `window.__folioDebug.setTier('free' | 'pro' | 'vip')` (or use `clearLicense()`, `simulateExpired()`, `inspect()`, or the dev-only toggle in **Settings → FolioForge Pro**). This helper is excluded from `npm run build` (`dist/`).
2. **Move a feature between Free and Pro:** Edit `FREE_TEMPLATE_IDS`, `FREE_VAULT_STARTER_COUNT`, or `PRO_FEATURES` in `src/config/license.ts` and adjust the matching `isFeatureLocked(...)` / `requirePro(...)` check in that component.
3. **Issue or revoke an offline VIP key:** Run `node scripts/generate-vip-key.mjs` to generate a key + SHA-256 hash, add only the hash to `GIFT_KEY_HASHES` in `src/config/license.ts` to issue it, or remove that hash and redeploy to revoke it.
