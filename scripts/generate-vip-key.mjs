#!/usr/bin/env node
/**
 * Local CLI helper to generate offline FolioForge Pro VIP / Gift keys
 * and their SHA-256 hashes (never bundled by Vite).
 *
 * Usage:
 *   node scripts/generate-vip-key.mjs        # generates 1 key
 *   node scripts/generate-vip-key.mjs 5      # generates 5 keys
 *
 * Keep the plaintext FF-VIP-XXXX-XXXX key private for the recipient.
 * Paste ONLY the SHA-256 hash into GIFT_KEY_HASHES in src/config/license.ts.
 */
import crypto from 'node:crypto';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // omits confusing 0/O/1/I

function randomSegment(length = 4) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

function generateVipKey() {
  return `FF-VIP-${randomSegment(4)}-${randomSegment(4)}`;
}

const rawCount = process.argv[2];
const count = Math.max(1, Math.min(50, Number.parseInt(rawCount ?? '1', 10) || 1));

console.log('\nFolioForge Pro — Offline VIP / Gift Key Generator');
console.log('==================================================\n');

const hashes = [];
for (let i = 0; i < count; i++) {
  const key = generateVipKey();
  const hash = crypto.createHash('sha256').update(key).digest('hex');
  hashes.push(hash);
  console.log(`Key  #${i + 1}: ${key}`);
  console.log(`Hash #${i + 1}: ${hash}\n`);
}

console.log('Paste ONLY the hash(es) into GIFT_KEY_HASHES in src/config/license.ts:\n');
console.log('export const GIFT_KEY_HASHES: string[] = [');
for (const h of hashes) {
  console.log(`  '${h}',`);
}
console.log('];\n');
