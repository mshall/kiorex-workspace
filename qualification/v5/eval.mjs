// Shared V5 evaluation harness (Part 26, 234, 235). Pure functions, no I/O, no network, no clocks.
// Used by every V5 workstream to score a detector or an optimiser against independently labelled synthetic cases.
//
// Rules this file enforces (Part 234): thresholds are pre-registered BEFORE a run and frozen; a dataset is split into a
// development part (may be used to tune) and a held-out part (final evidence only); negative controls (no defect) are part
// of every labelled set; metrics report counts, not just ratios, and say when a ratio is undefined.

/** Deterministic PRNG (mulberry32) so a manifest seed always yields the same dataset. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Confusion counts for a detector over labelled cases.
 * cases: [{ id, defect: boolean }]   predictions: Set or array of ids the detector flagged.
 */
export function confusion(cases, predictions) {
  const flagged = new Set(predictions);
  const ids = new Set();
  let tp = 0, fp = 0, fn = 0, tn = 0;
  for (const c of cases) {
    if (ids.has(c.id)) throw new Error(`duplicate case id ${c.id}`);
    ids.add(c.id);
    const hit = flagged.has(c.id);
    if (c.defect && hit) tp++;
    else if (!c.defect && hit) fp++;
    else if (c.defect && !hit) fn++;
    else tn++;
  }
  for (const id of flagged) if (!ids.has(id)) throw new Error(`prediction for unknown case ${id}`);
  return { tp, fp, fn, tn };
}

/** Ratios are null (undefined), never 0 or 1, when the denominator is empty. */
export function metrics({ tp, fp, fn, tn }) {
  const ratio = (n, d) => (d === 0 ? null : n / d);
  return {
    tp, fp, fn, tn,
    precision: ratio(tp, tp + fp),
    recall: ratio(tp, tp + fn),
    falsePositiveRate: ratio(fp, fp + tn),
    positives: tp + fn,
    negatives: fp + tn,
  };
}

/** Pre-registered thresholds. Freeze before running; a frozen object cannot be edited to fit the result. */
export function preregister(thresholds) {
  const keys = ["minPrecision", "minRecall", "maxFalsePositiveRate", "minPositives", "minNegatives"];
  for (const k of keys) {
    if (typeof thresholds[k] !== "number" || Number.isNaN(thresholds[k])) throw new Error(`threshold ${k} missing`);
  }
  return Object.freeze({ ...thresholds });
}

/** Verdict. An undefined ratio or too few labelled cases is INCONCLUSIVE, never PASS. */
export function verdict(m, t) {
  if (m.positives < t.minPositives || m.negatives < t.minNegatives) return "INCONCLUSIVE_TOO_FEW_CASES";
  if (m.precision === null || m.recall === null || m.falsePositiveRate === null) return "INCONCLUSIVE_UNDEFINED_RATIO";
  const ok = m.precision >= t.minPrecision && m.recall >= t.minRecall && m.falsePositiveRate <= t.maxFalsePositiveRate;
  return ok ? "PASS" : "FAIL";
}

/** Split labelled cases into development and held-out sets, deterministic and stratified by label. */
export function split(cases, seed, heldOutShare = 0.5) {
  const r = rng(seed);
  const dev = [], held = [];
  for (const label of [true, false]) {
    const group = cases.filter((c) => c.defect === label).sort((a, b) => (a.id < b.id ? -1 : 1));
    for (let i = group.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [group[i], group[j]] = [group[j], group[i]];
    }
    const cut = Math.round(group.length * heldOutShare);
    held.push(...group.slice(0, cut));
    dev.push(...group.slice(cut));
  }
  return { dev, held };
}

/**
 * Optimiser check (Part 235). Hard constraints are violations, not costs: any violation fails the plan outright.
 * plan: [{ taskId, resourceId }]  tasks: [{ id }]  resources: [{ id }]
 * eligible(taskId, resourceId) -> boolean   (clinical eligibility, credentials, device compatibility)
 */
export function checkAssignment(plan, tasks, resources, eligible) {
  const taskIds = new Set(tasks.map((t) => t.id));
  const resIds = new Set(resources.map((r) => r.id));
  const seen = new Set();
  const violations = [];
  for (const a of plan) {
    if (!taskIds.has(a.taskId)) violations.push({ kind: "unknown_task", taskId: a.taskId });
    else if (!resIds.has(a.resourceId)) violations.push({ kind: "unknown_resource", taskId: a.taskId });
    else if (!eligible(a.taskId, a.resourceId)) violations.push({ kind: "ineligible_assignment", taskId: a.taskId, resourceId: a.resourceId });
    if (seen.has(a.taskId)) violations.push({ kind: "duplicate_assignment", taskId: a.taskId });
    seen.add(a.taskId);
  }
  const unassigned = tasks.filter((t) => !seen.has(t.id)).map((t) => t.id);
  return { violations, unassigned, feasible: violations.length === 0, assigned: seen.size, total: tasks.length };
}
