#!/usr/bin/env python3
"""Writes the two GO/NO-GO matrices. Every CONDITIONAL GO is limited to kx-test with synthetic data and the flags set only there."""
import pathlib
root = pathlib.Path(__file__).resolve().parents[2]
C, N = "CONDITIONAL GO", "NO-GO"
COMMON = """## What every CONDITIONAL GO below means

- **Permitted scope:** local and kx-test use with synthetic data only.
- **Safeguards:** launch-locked flags stay OFF unless a gate with recorded evidence is set on kx-test; no real patient, provider, money, message or booking data; merge and migration apply stay disabled.
- **Reassessment:** after a deployed run on kx-test of the scenarios behind the row, with a browser, Arabic and RTL pass on any screen involved. Real use additionally needs the dependencies named in the row and the approvals in the dependency list.

No row is an unconditional GO. No capability has release-qualified (L4) evidence.
"""
surgical = [
 ("Unified provider identity", C, "migration apply, real records", "real data migration approval", "identity-core"),
 ("Hospital affiliation management", C, "hospital-portal decision screen (API only)", "hospital agreements", "surgical-agency"),
 ("Clinical privileges", C, "real privilege grants", "clinical governance approval of categories", "identity-core"),
 ("Domestic surgical discovery", C, "public listing of real providers", "verified provider data; browser and Arabic checks", "surgical-agency"),
 ("Domestic surgical booking", C, "real bookings and payments", "clinical safety review", "surgical-agency"),
 ("Hospital Partner Portal", C, "real partners", "partner onboarding and terms; deployed browser pass", "surgical-agency"),
 ("Surgeon Portal", N, "all of it: surgeon screens are not built", "build the screens", "professional-os"),
 ("Agency onboarding", C, "real licence acceptance", "tourism licensing review", "surgical-agency"),
 ("Agency Standalone SaaS", C, "private operations are API level", "agency terms; data processing agreement", "surgical-agency"),
 ("Agency Connected SaaS", C, "real coordination; Lab, Pharmacy and Radiology have no client", "agency and provider agreements", "surgical-agency"),
 ("Agency white-label", C, "custom domains and public use of a branded page", "branding and domain approval; deployed browser pass", "surgical-agency"),
 ("Medical tourism package publication", C, "public publication of real packages", "legal review of package terms", "surgical-agency"),
 ("Domestic agency-managed concierge", N, "real concierge service", "agency licence, agreements, support cover", "release owner"),
 ("International medical tourism", N, "all international sales and travel", "counsel, licensing, cross-border data and payment approvals", "founder"),
 ("Agency private supplier management", C, "real suppliers", "agency data terms", "surgical-agency"),
 ("Agency fleet management software", C, "live location; real drivers", "agency data terms", "surgical-agency"),
 ("Revenue Assurance", C, "enforcement against a real partner", "signed agreements; counsel", "revenue-assurance"),
 ("Acquisition attribution", C, "use against a real partner", "approved attribution window", "revenue-assurance"),
 ("Manual financial reconciliation", C, "real statements", "partner reporting agreement", "revenue-assurance"),
 ("Approved fixed service fees", N, "charging any fee", "approved fee schedule and signed agreement", "founder"),
 ("Percentage-based clinical transaction fees", N, "charging any percentage fee", "counsel opinion on medical referral and fee rules", "founder"),
 ("Kiorly Pay", C, "real collection; the checkout and a provider outage are tested with a synthetic provider only", "merchant account at a real provider; payment gate", "revenue-assurance"),
 ("Live PSP integration", N, "all live payments", "PSP contract, credentials, certification", "founder"),
 ("AI Revenue Assurance", N, "any model call; the advisor is a labelled mock", "AI gateway wiring and evaluation", "revenue-assurance"),
 ("Agency Financial Intelligence", C, "real figures", "agency data terms; deployed browser pass", "revenue-assurance"),
 ("Commercial dispute resolution", C, "binding outcomes with partners", "dispute terms in agreements", "revenue-assurance"),
 ("Synthetic surgical pilot", C, "any real person or partner", "kx-test flag gates set for the pilot window", "release owner"),
 ("Real domestic surgical pilot", N, "all", "partners, clinical safety sign-off, privacy review, legal", "founder"),
 ("Real medical tourism pilot", N, "all", "licensed agency, hospital agreements, legal and cross-border approvals", "founder"),
 ("Test deployment", C, "behaviour behind flags is not exercised there", "run the scenarios on kx-test", "release owner"),
 ("Restricted production", N, "all", "everything above plus production gate approval", "founder"),
 ("General commercial launch", N, "all", "restricted pilot evidence first", "founder"),
]
identity = [
 ("Canonical patient identity", C, "automatic linking from demographics", "typo matching defect closed and re-measured", "patient identity"),
 ("Canonical practitioner identity", C, "migration apply", "migration approval; real data quality review", "identity-core"),
 ("Canonical organization identity", C, "migration apply", "migration approval", "identity-core"),
 ("Canonical facility identity", C, "transfers between operators beyond correction", "migration approval", "identity-core"),
 ("Canonical branch identity", C, "branch switching not checked in a deployed browser", "migration approval", "identity-core"),
 ("Canonical workforce identity", C, "product adoption", "product mappings", "identity-core"),
 ("Medical tourism organization identity", C, "cross-vertical use", "licensing review", "identity-core"),
 ("Account linking", C, "real claims", "deployed claim and dispute run", "identity-access"),
 ("Single Sign-On", C, "new relying products", "deployed sign-in regression", "identity-access"),
 ("Multiple organization memberships", C, "enforcement inside products", "product adoption", "identity-access"),
 ("Workspace switching", C, "a deployed branch switch", "browser pass on kx-test with the flag on", "identity-access"),
 ("Professional credential reuse", C, "reuse across products", "verification procedure and source", "identity-access"),
 ("Clinical privilege enforcement", C, "enforcement outside surgical care", "clinical governance approval", "identity-core"),
 ("Universal Practitioner Calendar", C, "real external calendars (mock only)", "a real connector; product adapters on in test", "professional-os"),
 ("Cross-product booking conflict prevention", N, "any promise of real-time cross-product availability", "every booking channel connected and unknown sources handled", "professional-os"),
 ("Professional financial aggregation", N, "showing earnings as complete", "source domains must report earnings", "professional-os"),
 ("Organization financial aggregation", N, "consolidated or group figures", "group consolidation and reconciliation", "professional-os"),
 ("Agency cross-product integration", C, "live coordination between deployed products", "clients for Lab, Pharmacy, Radiology; deployed run", "surgical-agency"),
 ("Unified Marketplace profiles", C, "public publication", "profile consent and moderation", "professional-os"),
 ("Reputation", C, "public publication of real reviews; agency replies", "moderation policy", "professional-os"),
 ("Identity migration", C, "apply (dry run only)", "approval, backup, rehearsal on a copy", "identity-core"),
 ("Identity Governance Center", C, "merge on real records", "named stewards and procedure", "identity-core"),
 ("Standalone operation", C, "none beyond the common safeguards", "deployed product regression with identity unconfigured", "product-adoption"),
 ("Connected operation", N, "live registry resolution: never run", "product keys on kx-test and a deployed run", "product-adoption"),
 ("Test deployment", C, "behaviour behind flags is not exercised there", "run the scenarios on kx-test", "release owner"),
 ("Restricted production", N, "all", "production gate approval and the rows above", "founder"),
 ("General commercial activation", N, "all", "restricted production evidence", "founder"),
]
for path, title, rows in [("_docs/surgical-medical-tourism-v2/FINAL_GO_NO_GO_MATRIX.md", "Surgical Care & Medical Tourism 2.0", surgical),
                          ("_docs/universal-identity-v1/FINAL_GO_NO_GO_MATRIX.md", "Universal Healthcare Identity Framework 1.0", identity)]:
    n = sum(r[1] == C for r in rows)
    out = [f"# {title}: GO / NO-GO", "", f"11 Dec 2026 (final re-run). {n} CONDITIONAL GO, {len(rows)-n} NO-GO, 0 GO.", "", COMMON,
           "| Capability | Decision | Disabled or not covered | Remaining dependency | Owner |", "|---|---|---|---|---|"]
    out += ["| " + " | ".join(r) + " |" for r in rows]
    (root / path).write_text("\n".join(out) + "\n")
    print(path, len(rows), n)
