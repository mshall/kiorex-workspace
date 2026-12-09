// Scores a product detector against ground truth. detections = ["TYPE|recordId", ...] produced by running the PRODUCT on the dataset.
// usage: node score.mjs <name.truth.json> <detections.json>
import fs from "node:fs";
export function score(truth, controls, detections) {
  const T = new Set(truth), C = new Set(controls), D = new Set(detections);
  const types = [...new Set(truth.map((x) => x.split("|")[0]))];
  return Object.fromEntries(types.map((t) => {
    const of = (s) => [...s].filter((x) => x.startsWith(t + "|"));
    const d = of(D), tp = d.filter((x) => T.has(x)).length, truthN = of(T).length;
    return [t, { injected: truthN, detected: d.length, truePositive: tp, falsePositive: d.length - tp, falsePositiveOnNormalControls: d.filter((x) => C.has(x)).length, precision: d.length ? +(tp / d.length).toFixed(4) : null, recall: truthN ? +(tp / truthN).toFixed(4) : null }];
  }));
}
if (process.argv[1].endsWith("score.mjs") && process.argv[3]) {
  const t = JSON.parse(fs.readFileSync(process.argv[2]));
  console.log(JSON.stringify(score(t.truth, t.controls, JSON.parse(fs.readFileSync(process.argv[3]))), null, 1));
}
