#!/usr/bin/env python3
"""Writes the two requirement registries for the Surgical V2 and Universal Identity V1 programmes.
Statuses: BUILT (code and local fixture tests), PARTIAL, NOT_BUILT. Deployment and real-world evidence are recorded separately."""
import json, pathlib
root = pathlib.Path(__file__).resolve().parents[2]
SM = root / "_docs/surgical-medical-tourism-v2"
UI = root / "_docs/universal-identity-v1"
UI.mkdir(parents=True, exist_ok=True)
B, P, N = "BUILT", "PARTIAL", "NOT_BUILT"

surgical = {  # id: (status, remains, owner)
 "SMT-01": (B, "real practitioner data; migration of existing listings", "identity-core"),
 "SMT-02": (B, "real facility and branch data", "identity-core"),
 "SMT-03": (B, "run on real data after approved migration", "identity-core"),
 "SMT-04": (B, "hospital-portal screen for affiliation decisions", "surgical-agency"),
 "SMT-05": (B, "clinical governance approval of privilege categories", "identity-core"),
 "SMT-06": (B, "products other than surgical do not call it yet", "identity-access"),
 "SMT-07": (B, "clinically approved catalogue content", "surgical-agency"),
 "SMT-08": (B, "browser, RTL and accessibility checks", "surgical-agency"),
 "SMT-09": (B, "deployed journey run with synthetic accounts", "surgical-agency"),
 "SMT-10": (P, "no patient route to reject a quotation; fee components not split by responsible merchant", "surgical-agency"),
 "SMT-11": (B, "", "surgical-agency"),
 "SMT-12": (B, "clinical safety review", "surgical-agency"),
 "SMT-13": (B, "real licence verification process", "surgical-agency"),
 "SMT-14": (B, "wider multi-party agreements; legal templates", "surgical-agency"),
 "SMT-15": (B, "browser checks; several screens fix market EG and currency EGP", "surgical-agency"),
 "SMT-16": (P, "coordinator shift cover, supplier availability, white label, enterprise API; agency coordination of other verticals", "surgical-agency"),
 "SMT-17": (B, "counsel-approved attribution window", "revenue-assurance"),
 "SMT-18": (B, "signed agreements and counsel review; direct patient payments to a hospital or agency are not recorded", "revenue-assurance"),
 "SMT-19": (B, "partner-facing screens", "revenue-assurance"),
 "SMT-20": (B, "partner-facing screens", "revenue-assurance"),
 "SMT-21": (P, "rule based only; supplier price and overdue supplier payment rules; measured accuracy is on synthetic cohorts", "revenue-assurance"),
 "SMT-22": (B, "", "revenue-assurance"),
 "SMT-23": (P, "no Pay flow creates SURGICAL_FEE intents, so manual collections do not post to the ledger; fixture payments only", "revenue-assurance"),
 "SMT-24": (P, "private operations are API level with free-text availability", "surgical-agency"),
 "SMT-25": (P, "affiliation decisions, service reviews, evidence and statement screens", "surgical-agency"),
 "SMT-26": (P, "surgeon screens in the professional workspace", "professional-os"),
 "SMT-27": (P, "API only; agency portal screens; advisor is rule based", "revenue-assurance"),
 "SMT-28": (B, "synthetic only; see qualification results", "qualification"),
 "SMT-29": (P, "code deployed to kx-test with flags off; deployed behaviour not exercised; no restricted production", "release owner"),
}
d = json.loads((SM / "SURGICAL_V2_REQUIREMENT_REGISTRY.json").read_text())
d["asOf"] = "2026-12-11"
d["method"] = "sibling hand-over notes, merged code on kiorly-marketplace main and independent qualification runs; BUILT means built and exercised by local fixture tests only"
d["statusMeaning"] = {B: "built and exercised with synthetic fixtures", P: "part of the capability is missing", N: "not built"}
for r in d["requirements"]:
    r["status"], remains, r["owner"] = surgical[r["id"]]
    r.pop("notes", None)
    r["remains"] = remains
(SM / "SURGICAL_V2_REQUIREMENT_REGISTRY.json").write_text(json.dumps(d, indent=1) + "\n")

identity = [  # (capability, parts, status, remains, owner)
 ("Universal person association (patient and professional capacities)", "2", P, "no explicit person link; capacities share one account subject and stay isolated", "identity-core"),
 ("Enterprise master provider index", "3", B, "real data migration", "identity-core"),
 ("Enterprise master organization index", "4", B, "real data migration; relationship rows do not validate organization ids", "identity-core"),
 ("Facilities, branches, hierarchies", "5", B, "transfers, mergers and closure flows", "identity-core"),
 ("Universal relationship network", "6", B, "no screens; delegated access is recorded but not enforced", "identity-access"),
 ("Passport account linking and sign-on", "7", P, "practitioner claiming only; no organization confirmation, dispute flow or claim screen", "identity-access"),
 ("Membership and contextual authorization", "8", P, "only surgical enforces credential checks; products do not call the decision API", "identity-access"),
 ("Workspace switching", "8", P, "no facility or branch choice", "identity-access"),
 ("Professional home and task inbox", "9", B, "product feeds not all connected", "professional-os"),
 ("Universal practitioner calendar", "10", P, "no external calendar connectors; surgery reservations and product adapters only partly connected", "professional-os"),
 ("Organization workspace", "11", P, "memberships, subscriptions and contracts not on the organization home", "professional-os"),
 ("Medical tourism company across products", "12", P, "no agency coordination of the six verticals and no product entitlement revoke", "surgical-agency"),
 ("Universal workforce identity", "13", B, "product adoption", "identity-core"),
 ("Credential lifecycle and privileges", "14", B, "renewal is a new submission; no expiry reminders", "identity-access"),
 ("Unified marketplace profile", "15", B, "launch locked", "professional-os"),
 ("Reputation and reviews", "16", P, "facility and agency reviews not built", "professional-os"),
 ("Professional financial intelligence", "17", P, "empty until source domains report earnings; no telemedicine feed", "professional-os"),
 ("Organization financial intelligence", "18", P, "no group consolidation", "professional-os"),
 ("Identity-linked revenue assurance", "19", P, "revenue assurance uses opaque organization references", "revenue-assurance"),
 ("Identity migration framework", "20", P, "dry run only; apply is disabled and was never run on real data", "identity-core"),
 ("Identity governance and resolution", "21", B, "operator screens not browser checked", "identity-core"),
 ("Data ownership and privacy", "22", P, "consent and purpose are not part of the authorization decision", "identity-access"),
 ("Shared engine ownership", "23", B, "no new engine or ledger added", "all"),
 ("APIs and events", "24", P, "identity events are recorded without a published consumer contract", "identity-access"),
 ("Security architecture", "25", P, "independent penetration test not done", "release owner"),
 ("UI/UX, Arabic and accessibility", "26", P, "no live browser, RTL or accessibility pass on the new screens", "all"),
 ("Cross-product identity adoption", "30", P, "resolver clients in product repositories are not yet all merged or configured; never run against a live registry", "product-adoption"),
]
(UI / "UNIVERSAL_IDENTITY_REQUIREMENT_REGISTRY.json").write_text(json.dumps({
 "programme": "Universal Healthcare Identity Framework 1.0", "asOf": "2026-12-11",
 "method": d["method"], "statusMeaning": d["statusMeaning"],
 "requirements": [{"id": f"UIF-{i:02d}", "part": int(p), "capability": c, "status": s, "remains": r, "owner": o} for i, (c, p, s, r, o) in enumerate(identity, 1)],
}, indent=1) + "\n")
from collections import Counter
print("surgical", Counter(r["status"] for r in d["requirements"]))
print("identity", Counter(x[2] for x in identity))
