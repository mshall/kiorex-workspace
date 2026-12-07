/**
 * R12 — Global Core + Country Pack: deny-by-default for a synthetic second market.
 * Does not activate market.<cc>.live or move real PHI.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

type CountryPack = {
  code: string;
  live: boolean;
  currency: string;
  timezone: string;
  allowCrossBorderPhi: boolean;
  requiredPolicies: string[];
};

function resolvePack(packs: CountryPack[], code: string): CountryPack {
  const p = packs.find((x) => x.code === code);
  if (!p) throw Object.assign(new Error("COUNTRY_PACK_MISSING"), { code: "COUNTRY_PACK_MISSING" });
  return p;
}

function assertTransferAllowed(from: CountryPack, to: CountryPack, purpose: "PHI" | "AGGREGATE") {
  if (purpose === "PHI") {
    if (from.code !== to.code && !(from.allowCrossBorderPhi && to.allowCrossBorderPhi)) {
      throw Object.assign(new Error("CROSS_BORDER_PHI_DENIED"), { code: "CROSS_BORDER_PHI_DENIED" });
    }
  }
}

function assertLiveFeature(pack: CountryPack, feature: string) {
  if (!pack.live) throw Object.assign(new Error("MARKET_NOT_LIVE"), { code: "MARKET_NOT_LIVE", feature });
  if (!pack.requiredPolicies.includes(feature)) {
    throw Object.assign(new Error("POLICY_MISSING"), { code: "POLICY_MISSING", feature });
  }
}

describe("R12 country-pack conformance (synthetic)", () => {
  const packs: CountryPack[] = [
    { code: "EG", live: false, currency: "EGP", timezone: "Africa/Cairo", allowCrossBorderPhi: false, requiredPolicies: ["consent", "retention"] },
    { code: "ZY", live: false, currency: "ZYD", timezone: "UTC", allowCrossBorderPhi: false, requiredPolicies: ["consent"] },
  ];

  it("loads a second synthetic pack without forking EG domain defaults", () => {
    const eg = resolvePack(packs, "EG");
    const zy = resolvePack(packs, "ZY");
    assert.notEqual(eg.currency, zy.currency);
    assert.equal(eg.allowCrossBorderPhi, false);
    assert.equal(zy.allowCrossBorderPhi, false);
  });

  it("denies cross-border PHI and refuses gated features while not live", () => {
    const eg = resolvePack(packs, "EG");
    const zy = resolvePack(packs, "ZY");
    assert.throws(() => assertTransferAllowed(eg, zy, "PHI"), (e: Error & { code?: string }) => e.code === "CROSS_BORDER_PHI_DENIED");
    assert.throws(() => assertLiveFeature(zy, "consent"), (e: Error & { code?: string }) => e.code === "MARKET_NOT_LIVE");
    assert.throws(() => resolvePack(packs, "XX"), (e: Error & { code?: string }) => e.code === "COUNTRY_PACK_MISSING");
  });
});
