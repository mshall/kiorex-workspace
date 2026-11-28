#!/usr/bin/env node
// Generates the dedicated reference-catalogue feed credentials of ONE environment (ADR-063 addendum): a fresh key id and a fresh 32-byte secret for the Pharmacy and for the Lab.
// Usage: node scripts/gen-reference-feed-credentials.mjs <env>      (env: test | pilot | prod | any lower-case label)
// Writes _private/reference-feed-<env>-<timestamp>/{platform,pharmacy,lab}.patch.json (git-ignored, mode 0600) and prints ONLY the file paths and variable names, never a value.
// Each file is a JSON PATCH for the environment's secret bag: merge the keys into the existing bag JSON (a bag write replaces the whole value, so read the bag first, add these keys, write it back).
//   platform  /kx/<env>/platform : KIORLY_REFERENCE_FEED_CLIENTS  (JSON array text, one entry per product; during a rotation keep the old entry too: at most two per product)
//   pharmacy  /kx/<env>/pharmacy : KIOREX_REFERENCE_FEED_CLIENT_KEY, KIOREX_REFERENCE_FEED_CLIENT_SECRET
//   lab       /kx/<env>/lab      : KIOREX_REFERENCE_FEED_CLIENT_KEY, KIOREX_REFERENCE_FEED_CLIENT_SECRET
// It never touches AWS and never reuses the plan-price pair (KIORLY_PLANS_ADMIN_CLIENT_* / KIOREX_PLANS_ADMIN_CLIENT_*).
import { randomBytes } from 'node:crypto';
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const env = process.argv[2];
if (!env || !/^[a-z][a-z0-9-]{1,20}$/.test(env)) { console.error('Usage: node scripts/gen-reference-feed-credentials.mjs <env>   (lower-case label such as test, pilot, prod)'); process.exit(2); }

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 13); // 20261129T1015
const dir = join(root, '_private', `reference-feed-${env}-${stamp}`);
mkdirSync(dir, { recursive: true, mode: 0o700 });

const mk = (product, prefix) => ({ product, keyId: `${prefix}-${env}-${randomBytes(6).toString('hex')}`, secret: randomBytes(32).toString('base64url') });
const pharmacy = mk('kiorly-pharmacy', 'rfph'), lab = mk('kiorly-lab', 'rflb');

const files = {
  'platform.patch.json': { KIORLY_REFERENCE_FEED_CLIENTS: JSON.stringify([pharmacy, lab]) },
  'pharmacy.patch.json': { KIOREX_REFERENCE_FEED_CLIENT_KEY: pharmacy.keyId, KIOREX_REFERENCE_FEED_CLIENT_SECRET: pharmacy.secret },
  'lab.patch.json': { KIOREX_REFERENCE_FEED_CLIENT_KEY: lab.keyId, KIOREX_REFERENCE_FEED_CLIENT_SECRET: lab.secret },
};
for (const [name, body] of Object.entries(files)) { const p = join(dir, name); writeFileSync(p, JSON.stringify(body, null, 2) + '\n', { mode: 0o600 }); chmodSync(p, 0o600); }

console.log(`Reference feed credentials for "${env}" written (values are NOT printed):`);
console.log(`  ${join(dir, 'platform.patch.json')}   -> bag /kx/${env}/platform : KIORLY_REFERENCE_FEED_CLIENTS`);
console.log(`  ${join(dir, 'pharmacy.patch.json')}   -> bag /kx/${env}/pharmacy : KIOREX_REFERENCE_FEED_CLIENT_KEY, KIOREX_REFERENCE_FEED_CLIENT_SECRET`);
console.log(`  ${join(dir, 'lab.patch.json')}   -> bag /kx/${env}/lab : KIOREX_REFERENCE_FEED_CLIENT_KEY, KIOREX_REFERENCE_FEED_CLIENT_SECRET`);
console.log('Merge each patch into the existing bag JSON (a bag write replaces the whole value), redeploy or restart the three services, then delete the folder.');
