// Provenance for vendored package tarballs: digests, packed identity, and a normalised digest that ignores bundler content-hash chunk names
// (two builds of the same source can differ only in `ports-AbC123xY.d.ts` style names; the runtime JavaScript is then identical).
// Reproducibility is verified separately by rebuilding from the source commit (docs in _docs/depth-master/E_COMPATIBILITY_AND_PROVENANCE.md).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, statSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHUNK = /-[A-Za-z0-9_-]{8}(?=\.(?:d\.)?c?m?[jt]s\b)/g; // ports-BM5UuL05.d.ts -> ports.d.ts
export const normaliseName = (s) => s.replace(CHUNK, "");
const walk = (d, base = d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p, base) : [p.slice(base.length + 1)]; });

/** Extracts a tarball into a fresh temp directory (caller removes it with `cleanup`). */
export function extract(tgz) {
  const dir = mkdtempSync(join(tmpdir(), "kx-prov-"));
  execFileSync("tar", ["-xzf", tgz, "-C", dir], { stdio: "ignore" });
  return { root: join(dir, "package"), dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

export function provenance(tgz) {
  const bytes = readFileSync(tgz);
  const x = extract(tgz);
  try {
    const pkg = JSON.parse(readFileSync(join(x.root, "package.json"), "utf8"));
    const files = walk(x.root).sort();
    const h = createHash("sha256");
    for (const f of files) { const c = normaliseName(readFileSync(join(x.root, f), "utf8")); h.update(`${normaliseName(f)}\0${createHash("sha256").update(c).digest("hex")}\n`); }
    return {
      sha256: createHash("sha256").update(bytes).digest("hex"), integrity: `sha512-${createHash("sha512").update(bytes).digest("base64")}`,
      bytes: bytes.length, files: files.length, packedName: pkg.name, packedVersion: pkg.version, normalisedDigest: h.digest("hex"),
    };
  } finally { x.cleanup(); }
}
