import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, appendFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FORMS, formPoint, orbitLayout, parseColor, seeded } from "../src/geometry.ts";

test("every formation is a closed curve inside the scene box", () => {
  for (const f of FORMS) for (let i = 0; i <= 200; i++) for (const v of formPoint(f, i / 200)) assert.ok(Number.isFinite(v) && Math.abs(v) <= 1.3, `${f} ${v}`);
  for (const f of FORMS.filter((x) => x !== "orb")) formPoint(f, 0).forEach((v, i) => assert.ok(Math.abs(v - formPoint(f, 1)[i]) < 1e-9, f));
});

test("the ecosystem layout takes any number of nodes: a future category needs configuration only", () => {
  for (const n of [1, 6, 7, 11]) {
    const places = orbitLayout(n, 200, 120);
    assert.equal(places.length, n);
    assert.equal(new Set(places.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`)).size, n);
  }
});

test("colours and seeded demo data are deterministic", () => {
  assert.deepEqual(parseColor("#362FA2", [0, 0, 0]), [54, 47, 162]);
  assert.deepEqual(parseColor("rgb(3, 105, 161)", [0, 0, 0]), [3, 105, 161]);
  assert.deepEqual(parseColor("hsl(1 2% 3%)", [1, 2, 3]), [1, 2, 3]);
  const a = seeded(5), b = seeded(5);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
});

test("vendor.cjs copies the kit and --check catches an edited copy", () => {
  const dir = mkdtempSync(join(tmpdir(), "kxm-")), script = new URL("../scripts/vendor.cjs", import.meta.url).pathname;
  try {
    execFileSync(process.execPath, [script, dir]);
    execFileSync(process.execPath, [script, dir, "--check"]);
    appendFileSync(join(dir, "ui.ts"), "// edited\n");
    assert.throws(() => execFileSync(process.execPath, [script, dir, "--check"], { stdio: "pipe" }));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the kit loads nothing from the network and keeps no global debug handles", () => {
  for (const f of ["runtime", "ui", "index", "scenes/molecule", "scenes/orb", "scenes/light", "scenes/beam", "scenes/orbit", "scenes/iris", "scenes/grain"]) {
    const src = readFileSync(new URL(`../src/${f}.ts`, import.meta.url), "utf8");
    assert.doesNotMatch(src, /https?:\/\/|fetch\(|XMLHttpRequest|window\.__|getUserMedia/, f);
  }
});

test("the dental and surgical icons have one canonical drawing and match their SVG files", () => {
  const src = readFileSync(new URL("../../_brand/icons/care-icons.ts", import.meta.url), "utf8");
  for (const [file, key] of [["tooth", "TOOTH_PATH"], ["surgical", "SURGICAL_PATH"]]) {
    const d = new RegExp(`${key} = "([^"]+)"`).exec(src)[1];
    assert.ok(readFileSync(new URL(`../../_brand/icons/${file}.svg`, import.meta.url), "utf8").includes(`d="${d}"`), file);
  }
});
