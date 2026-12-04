// Repo roots for the traceability audit. Paths are relative to the workspace (kiorex-v2) except CLINIC_MAIN,
// which is the live Clinic checkout (branch main) that sits next to the workspace; resolved via env or the sibling dir.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const WORKSPACE = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const clinicMainCandidates = [process.env.KIORLY_CLINIC_MAIN, join(WORKSPACE, "..", "kiorly-clinics-management")].filter(Boolean);
export const CLINIC_MAIN = clinicMainCandidates.find((p) => existsSync(join(p, "apps/api/src"))) ?? null;

/** id -> { path, role, product } ; product keys: C Clinic, P Pharmacy, L Lab, R Radiology, D Dental, KX Kiorex, PP Passport, PKG shared package */
export const SNAP = process.env.TRACE_SNAPSHOT || null; // directory written by snapshot.mjs (remote-tip exports); null = read working checkouts
const base = (id, p) => (SNAP ? join(SNAP, id) : p);
export const SNAPSHOT_MANIFEST = SNAP && existsSync(join(SNAP, "snapshot-manifest.json")) ? JSON.parse(readFileSync(join(SNAP, "snapshot-manifest.json"), "utf8")) : null;
export const CONTRACTS_DIR = base("kiorex-contracts", join(WORKSPACE, "kiorex-contracts"));
export const REPOS_RAW = [
  { id: "kiorly-clinic", path: CLINIC_MAIN, product: "C", branchHint: "main", required: false },
  { id: "kiorex-platform", path: join(WORKSPACE, "kiorex-platform"), product: "KX" },
  { id: "kiorly-pharmacy", path: join(WORKSPACE, "kiorly-pharmacy"), product: "P" },
  { id: "kiorly-lab", path: join(WORKSPACE, "kiorly-lab"), product: "L" },
  { id: "kiorly-radiology", path: join(WORKSPACE, "kiorly-radiology"), product: "R" },
  { id: "kiorly-dental", path: join(WORKSPACE, "kiorly-dental"), product: "D" }, // own repository since 4 Dec 2026 (ADR-107)
  { id: "kiorex-account", path: join(WORKSPACE, "kiorex-account"), product: "PP" },
  { id: "kiorex-erx-core", path: join(WORKSPACE, "kiorex-erx-core"), product: "PKG" },
  { id: "kiorex-patient-identity", path: join(WORKSPACE, "kiorex-patient-identity"), product: "PKG" },
  { id: "kiorex-pay-contract", path: join(WORKSPACE, "kiorex-pay-contract"), product: "PKG" },
  { id: "kiorly-staff-app", path: join(WORKSPACE, "kiorly"), product: "STAFF" },
  { id: "workspace-engines", path: join(WORKSPACE, "platform/engines"), product: "PKG" },
];
export const REPOS = REPOS_RAW.map((r) => ({ ...r, path: r.id === "workspace-engines" ? (SNAP ? join(SNAP, "workspace-root/platform/engines") : r.path) : r.id === "kiorly-clinic" ? (SNAP ? join(SNAP, "kiorly-clinic") : r.path) : base(r.id, r.path) })).filter((r) => r.path && existsSync(r.path));

export const SKIP_DIRS = new Set(["node_modules", "dist", "dist-reg", "dist-pack", "generated", "vendor", ".git", ".next", "build", "coverage", "_legacy", "migrations", "playwright-report", ".turbo", "ios", "android", "test-results", "dist-types"]);
export const skipDir = (name) => SKIP_DIRS.has(name) || name.startsWith("dist") || name === ".claude" || name === "_wt";
export const SRC_EXT = /\.(ts|tsx|mjs|cjs|js)$/;
export const isTestFile = (rel) => /(^|\/)(test|tests|__tests__|e2e|testkit|fixtures)\//.test(rel) || /\.(test|spec|node\.test|unit\.spec|e2e-spec)\.(ts|tsx|mjs|cjs|js)$/.test(rel) || /(^|\/)(th-test-kit|test-kit|helpers)\.ts$/.test(rel);
