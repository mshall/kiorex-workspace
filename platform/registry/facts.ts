// Facts about the live products, read from their own sources (never hand-copied), so a manifest cannot drift from the code.
// Read-only: this file opens product source files and the contracts package; it never imports product code.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

export const WORKSPACE = resolve(import.meta.dirname, "..", "..");
export const path = (...p: string[]) => join(WORKSPACE, ...p);
const read = (...p: string[]) => readFileSync(path(...p), "utf8");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

export interface CatalogueFlag { key: string; product: string; launchLocked: boolean; dependsOn?: string[]; class: string; keyPattern?: string }
export interface IndexedEvent { type: string; aliases?: string[]; producer: string; status: string; aggregateType?: string }

export function siblingsPresent(): { ok: boolean; missing: string[] } {
  const need = ["kiorex-contracts/flags/catalogue.json", "kiorex-contracts/events/index.json", "kiorly-lab/apps/api/src/auth/rbac.ts", "kiorly-pharmacy/apps/api/src/auth/permissions.ts", "clinics-management/apps/api/prisma/schema.prisma"];
  const missing = need.filter((n) => !existsSync(path(n)));
  return { ok: missing.length === 0, missing };
}

export function catalogueFlags(): CatalogueFlag[] {
  const c = JSON.parse(read("kiorex-contracts", "flags", "catalogue.json"));
  return (Array.isArray(c) ? c : c.flags) as CatalogueFlag[];
}

export function indexedEvents(): IndexedEvent[] {
  return JSON.parse(read("kiorex-contracts", "events", "index.json")).events as IndexedEvent[];
}

/** The string literals inside `export const PERMISSIONS = [ ... ] as const`. */
function permissionArray(src: string): string[] {
  const s = stripComments(src);
  const start = s.indexOf("export const PERMISSIONS = [");
  if (start < 0) throw new Error("PERMISSIONS array not found");
  const body = s.slice(start, s.indexOf("] as const", start));
  return [...body.matchAll(/"([a-z][a-z0-9_.]*)"/g)].map((m) => m[1] as string);
}

export const labPermissions = () => permissionArray(read("kiorly-lab", "apps", "api", "src", "auth", "rbac.ts"));
export const pharmacyPermissions = () => permissionArray(read("kiorly-pharmacy", "apps", "api", "src", "auth", "permissions.ts"));

/** Clinic authorises by role (`@Roles`), not by fine-grained permission: its manifest permissions are one key per tenant role. */
const PLATFORM_ROLES = new Set(["PLATFORM_SUPER_ADMIN", "SALES_REP"]);
export function clinicTenantRoles(): string[] {
  const s = read("clinics-management", "apps", "api", "prisma", "schema.prisma");
  const block = s.slice(s.indexOf("enum UserRole {"), s.indexOf("}", s.indexOf("enum UserRole {")));
  return block.split("\n").map((l) => l.trim()).filter((l) => /^[A-Z][A-Z_]+$/.test(l) && !PLATFORM_ROLES.has(l));
}

export interface ProductFlagSplit { namespaced: CatalogueFlag[]; templated: CatalogueFlag[]; unNamespaced: CatalogueFlag[] }
/** Splits a product's catalogue flags into the ones its vertical owns (`<id>.`), templated keys, and shared-capability flags filed under the product. */
export function productFlags(productKey: string, id: string): ProductFlagSplit {
  const mine = catalogueFlags().filter((f) => f.product === productKey);
  return {
    namespaced: mine.filter((f) => f.key.startsWith(`${id}.`) && !f.key.includes("<")),
    templated: mine.filter((f) => f.key.includes("<")),
    unNamespaced: mine.filter((f) => !f.key.startsWith(`${id}.`)),
  };
}

export const producedEvents = (productKey: string): IndexedEvent[] => indexedEvents().filter((e) => e.producer === productKey);
