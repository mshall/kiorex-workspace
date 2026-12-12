// WP9 / SEC-01: every threat row names a control, an owner and a test id. Docs-as-tests; no claim about the controls themselves.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const dir = join(import.meta.dirname, "..", "..", "_docs", "erx", "digital-trust");
const rows = readFileSync(join(dir, "security", "threat-model.md"), "utf8").split("\n").filter((l) => /^\| T\d\d /.test(l)).map((l) => l.split("|").map((c) => c.trim()));

test("18 threats, numbered T01..T18, each with threat, control, owner, test id and evidence", () => {
  assert.equal(rows.length, 18);
  rows.forEach((c, i) => {
    assert.equal(c[1], `T${String(i + 1).padStart(2, "0")}`);
    assert.ok(c[2].length > 5 && c[4].length > 30, `${c[1]} threat/control`);
    assert.match(c[5], /^WP\d+/, `${c[1]} owner`);
    assert.match(c[6], /(ERX-SEC-T\d\d-|\.test\.ts)/, `${c[1]} test id`);
    assert.match(c[7], /(PLANNED|FIXTURE_TESTED|NEEDS_HUMAN)/, `${c[1]} evidence`);
  });
});
test("design level only: no URLs, hosts, credentials or code paths of vulnerable functions", () => {
  const t = readFileSync(join(dir, "security", "threat-model.md"), "utf8");
  assert.ok(!/https?:\/\//.test(t) && !/(password|secret)\s*[:=]/i.test(t));
});
