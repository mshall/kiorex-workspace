import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));

describe("unit economics synthetic fixture", () => {
  it("reconciles contribution formulas to expected values", () => {
    const raw = JSON.parse(readFileSync(join(dir, "unit-economics-fixture.json"), "utf8")) as {
      inputs: Record<string, number>;
      expected: Record<string, number>;
    };
    const i = raw.inputs;
    const saasMrr = i.paidOrgs * i.mrrPerOrg;
    const marketplaceNet = i.marketplaceNetFees - i.refunds - i.pspFees;
    const realizedRevenue = saasMrr + marketplaceNet;
    const variableCost = i.variableHosting + i.variableAi + i.variableComms + i.variableSupportFullyLoaded;
    const contribution = realizedRevenue - variableCost;
    const supportMinutesPerWorkflow = i.supportMinutes / i.completedCoreWorkflows;
    assert.equal(saasMrr, raw.expected.saasMrr);
    assert.equal(marketplaceNet, raw.expected.marketplaceNet);
    assert.equal(realizedRevenue, raw.expected.realizedRevenue);
    assert.equal(variableCost, raw.expected.variableCost);
    assert.equal(contribution, raw.expected.contribution);
    assert.equal(supportMinutesPerWorkflow, raw.expected.supportMinutesPerWorkflow);
  });
});
