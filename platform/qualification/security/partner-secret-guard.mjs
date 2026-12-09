// Repro D-QUAL-02: does the production boot guard cover partner webhook/client secrets that default to published values?
// Runs the platform's own guard and config with NODE_ENV=production, every GUARDED secret set to a random value and the
// partner secrets left unset. usage (cwd = kiorex-platform/apps/api): npx tsx <this file>
import crypto from "node:crypto";
import path from "node:path";
process.env.NODE_ENV = "production";
for (const k of ["PHARMACY", "LAB", "LAB_NURSE"]) for (const s of ["CLIENT_SECRET", "WEBHOOK_SECRET"]) delete process.env[`KIORLY_${k}_${s}`];
const load = async (f) => { const m = await import(path.resolve(f)); return m.default ?? m; };
const sec = await load("src/common/security.ts");
for (const k of Object.keys(sec.KIOREX_DEV_SECRET_DEFAULTS)) process.env[k] = crypto.randomBytes(48).toString("base64");
let boots = true; try { sec.assertProductionSecrets(); } catch { boots = false; }
const cfg = await load("src/common/config.ts");
const c = cfg.cfg();
const fallback = Object.entries(c ?? {}).filter(([k, v]) => /^(pharmacy|lab|labNurse)(Client|Webhook)Secret$/.test(k) && /dev|change_me/i.test(String(v))).map(([k]) => k);
console.log(JSON.stringify({ bootGuardAllowsStart: boots, partnerSecretsStillOnPublishedDefaults: fallback, defect: boots && fallback.length > 0 }));
