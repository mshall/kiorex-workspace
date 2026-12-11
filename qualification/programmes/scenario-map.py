"""
Scenario register for Surgical V2.0 (PART 32) and Universal Identity V1.0 (PART 27).

Each scenario maps to the tests that assert it. A result is computed from the runners' JSON reports, never typed:
  PASS          every mapped test ran and passed, and together they assert the whole scenario
  PASS_PARTIAL  the mapped tests passed but assert only part of it (the note says which part is missing)
  FAIL          a mapped test failed
  SKIPPED       a mapped test did not run
  NOT_RUN       nothing can assert it today (the note says why)

Usage: python3 scenario-map.py <out-dir> <jest-or-vitest-report.json>...
"""
import json, os, sys

def N(note): return {"not_run": note}
def P(note, *t): return {"tests": list(t), "partial": note}
def T(*t): return {"tests": list(t)}

# test keys: (file stem, substring of the test name)
def f(stem, sub=""): return (stem, sub)
MT_DOM = f("medical-travel", "domestic: lists only"); MT_AG = f("medical-travel", "agency: onboarding"); MT_ISO = f("medical-travel", "isolation, standalone")
RA = lambda s: f("revenue-assurance", s)
CL = lambda s: f("surgical-care-closure", s)
V42 = lambda s: f("surgical-care-v42", s)
REG = f("surgical-registry", "needs every step")
IC = lambda s: f("identity-core.int", s)
IR = lambda s: f("identity-relationships", s)
PR = lambda s: f("professional.int", s)
QS = lambda i: f("q-surgical", "[S-%03d]" % i)
QI = lambda i: f("q-identity", "[I-%03d]" % i)
SIM = f("q-sim", "synthetic") if False else f("q-sim", "[S-100]")
WS = lambda s: f("workspace", s)
AUD = f("audit-integrity", "")

S = {}
S[1] = T(MT_DOM)
for i in (2, 3, 4, 5, 6, 7): S[i] = T(QS(i))
S[8] = T(MT_DOM, REG); S[9] = T(QS(9)); S[10] = T(QS(10)); S[11] = T(QS(11)); S[12] = T(REG); S[13] = T(QS(13))
S[14] = T(CL("only the assigned coordinator/ops issue"))
S[15] = T(MT_AG)
S[16] = T(V42("needs a reason and the patient"))
S[17] = T(CL("overlapping intervals on the same facility resource")); S[18] = T(CL("parallel attempts for one slot"))
S[19] = T(IR("refuses to publish a package, assign or reassign"))
S[20] = T(V42("reassignment invalidates"))
S[21] = T(CL("readiness needs authoritative evidence"), QS(21))
for i in (22, 23, 24): S[i] = T(QS(i))
S[25] = T(RA("layer 7"), SIM)
S[26] = T(MT_AG); S[27] = T(MT_AG, QS(27))
for i in (28, 29, 30, 31, 32, 33): S[i] = T(QS(i))
S[34] = T(MT_AG); S[35] = T(MT_AG)
for i in (36, 37, 38): S[i] = T(QS(i))
S[39] = T(MT_AG, MT_ISO); S[40] = T(MT_AG); S[41] = T(QS(41)); S[42] = T(MT_ISO); S[43] = T(MT_ISO); S[44] = T(QS(44))
S[45] = T(MT_ISO); S[46] = T(MT_ISO); S[47] = T(QS(47)); S[48] = T(MT_AG, CL("readiness needs authoritative evidence"))
S[49] = P("clinical return-home clearance is asserted; it is not tied to an approved travel return leg", QS(21))
S[50] = P("agency command-center money figures only; there is no agency statement reconciliation flow under test", RA("layers 11, 12"))
S[51] = T(RA("51/54/55")); S[52] = T(RA("52/53")); S[53] = T(RA("52/53")); S[54] = T(QS(54)); S[55] = T(QS(55)); S[56] = T(RA("56/61"))
for i in (57, 58, 59): S[i] = T(RA("51/54/55"))
S[60] = P("an ATTRIBUTION dispute is opened; its decision path is asserted only for a fee dispute", QS(60), RA("layers 10 and 77"))
S[61] = T(RA("56/61")); S[62] = T(RA("62: a cancelled case")); S[63] = T(RA("63/66/67"))
S[64] = T(RA("64/65/68/69")); S[65] = T(RA("64/65/68/69")); S[66] = T(RA("63/66/67")); S[67] = T(RA("63/66/67"))
S[68] = T(RA("layer 7"))
S[69] = N("not scripted: no test amends a quotation after a differing invoice and re-runs detection")
S[70] = T(RA("layers 3/8/15")); S[71] = T(QS(71)); S[72] = T(QS(72)); S[73] = T(RA("layers 3/8/15"))
S[74] = T(RA("layers 3/8/15")); S[75] = T(RA("layers 3/8/15")); S[76] = T(RA("layers 3/8/15"))
S[77] = T(RA("S-077/078"))
S[78] = N("the direct-payment flow is built and tested for the hospital as payee; no test records a payment to an agency")
S[79] = P("deposit is exercised as a partial payment followed by the balance", V42("pending and failed never settle"))
for i in (80, 81, 82, 83): S[i] = T(V42("partial refunds, dispute, won, and chargeback"))
S[84] = T(RA("layers 3/8/15")); S[85] = T(QS(128), CL("settlement happens only through Kiorly Pay")); S[86] = T(RA("layers 3/8/15"))
S[87] = T(CL("settlement happens only through Kiorly Pay"))
S[88] = N("surgical fees can now be paid through a Kiorly Pay checkout; no test drives it, so merchant checks are not asserted")
S[89] = T(RA("layers 3/8/15"))
S[90] = P("an overdue unpaid fee is detected in the simulation; a missing bank or PSP settlement file has no import to test", SIM)
S[91] = T(RA("layer 7")); S[92] = T(RA("layer 7")); S[93] = T(RA("layers 10 and 77")); S[94] = T(RA("layers 10 and 77"))
S[95] = T(RA("layers 10 and 77")); S[96] = T(RA("layers 3/8/15")); S[97] = T(RA("layers 10 and 77")); S[98] = T(RA("64/65/68/69"))
S[99] = T(RA("layers 10 and 77")); S[100] = T(RA("layer 7"), SIM)
S[101] = T(MT_ISO); S[102] = T(MT_ISO); S[103] = T(RA("layers 11, 12")); S[104] = T(REG); S[105] = T(QS(105))
S[106] = T(CL("patient A cannot read")); S[107] = T(CL("travel: partner sees only own")); S[108] = T(MT_ISO)
S[109] = P("a cross-market booking is refused; cross-market identity resolution itself is not exercised", QS(109))
S[110] = P("a partner statement keeps only its own covered cases; there is no other surveillance surface to attack", RA("layer 7"))
S[111] = T(QS(111)); S[112] = T(QS(112)); S[113] = T(QS(113))
S[114] = P("revoked clinical consent re-blocks readiness; no separate data-sharing consumer exists to assert", CL("readiness needs authoritative evidence"))
S[115] = T(QS(115)); S[116] = T(MT_AG, QS(116)); S[117] = T(CL("body actor / clinicianApproved spoofing"))
S[118] = T(QS(118), V42("sensitive ops refuse a token without fresh MFA")); S[119] = T(QS(119)); S[120] = T(AUD)
S[121] = T(QS(121)); S[122] = T(REG); S[123] = T(QS(123)); S[124] = T(QS(124)); S[125] = T(QS(125), CL("accept is atomic"))
S[126] = T(CL("parallel attempts for one slot")); S[127] = T(QS(127)); S[128] = T(QS(128)); S[129] = T(QS(129))
for i in (130, 131, 132): S[i] = P("the failure is a database error inside the transaction, not a killed process", QS(i))
S[133] = N("not applicable yet: surgical and revenue-assurance events are record-only, no consumer receives them")
S[134] = P("duplicate Pay subject events are asserted; surgical domain events have no consumer", CL("settlement happens only through Kiorly Pay"))
S[135] = N("no surgical event consumer exists to receive a delayed event")
S[136] = N("no surgical event consumer exists to receive events out of order")
S[137] = N("EMPI runs in the same process; there is no outage injection point")
S[138] = N("the provider registry runs in the same process; there is no outage injection point")
S[139] = N("the fee checkout that calls the payment provider is built but no test drives it, with or without an outage")
S[140] = N("surgical and travel flows send no messages")
S[141] = N("no hospital integration exists")
S[142] = N("no agency integration exists")
S[143] = P("recovery after an injected transaction failure; no multi-system reconciliation", QS(143))
S[144] = N("a rollback drill needs a deployment; not authorised in this pass (migrations are additive)")
S[145] = {"tests": [f("dr-restore", "restore")]}

I = {}
I[1] = T(IC("needs a second person to verify"), QI(1)); I[2] = T(QI(2)); I[3] = T(QI(3)); I[4] = T(QI(4)); I[5] = T(QI(5)); I[6] = T(QI(6))
I[7] = T(QS(29)); I[8] = T(PR("marketplace booking is refused"))
I[9] = P("telemedicine commitments share the calendar; the telemedicine session itself is not part of this identity test", QI(81))
I[10] = N("referral to laboratory and radiology is a product-repository flow; not exercised against canonical identity")
I[11] = N("prescription authority lives in the product repositories and eRx; not exercised against canonical identity")
I[12] = T(QI(12)); I[13] = T(QI(13)); I[14] = T(QI(14)); I[15] = T(QI(15)); I[16] = T(QI(16)); I[17] = T(QI(17)); I[18] = T(QI(18))
I[19] = T(QI(19), IC("a merged practitioner stops being eligible")); I[20] = T(QI(20), IC("a merged practitioner stops being eligible"))
I[21] = T(QI(21), IC("merges only with a second reviewer")); I[22] = T(IR("never trusts a submitted credential")); I[23] = T(QI(23)); I[24] = T(QI(24)); I[25] = T(QI(25))
I[26] = T(IC("needs a second person to verify"))
I[27] = T(QI(41)); I[28] = T(QI(28)); I[29] = T(QI(29)); I[30] = T(QI(30)); I[31] = T(QI(31))
I[32] = T(IC("renames a legal entity by correction")); I[33] = T(QI(33)); I[34] = T(QI(34))
I[35] = T(IC("raises candidates from names")); I[36] = T(IC("raises candidates from names")); I[37] = T(IC("renames a legal entity by correction"))
I[38] = T(IC("merges only with a second reviewer")); I[39] = T(IC("merges only with a second reviewer"), QI(41)); I[40] = T(QI(40))
I[41] = T(QI(41)); I[42] = T(MT_ISO); I[43] = T(MT_AG); I[44] = T(QI(44))
I[45] = T(QS(28)); I[46] = T(QS(30)); I[47] = T(QS(29)); I[48] = T(QS(31))
NAMES = ("CLINIC", "LAB", "RADIOLOGY", "PHARMACY", "NURSE", "DENTAL")
for i, name in zip(range(49, 55), NAMES):
    I[i] = P("platform API asserted; the product's own client was not run against it" if name in ("CLINIC", "NURSE", "DENTAL") else "platform API asserted; this product has no client for it yet", f("q-coordination", "[I-%03d]" % i))
I[55] = P("the agency sees its own cases in the command center; clinical case access by an agency is not offered", RA("layers 11, 12"))
I[56] = T(MT_ISO); I[57] = T(MT_ISO); I[58] = T(MT_ISO); I[59] = T(RA("layers 11, 12"), MT_ISO)
I[60] = T(f("medical-travel-round2", "entitlement can be withdrawn"))
I[61] = P("workspaces are derived from memberships in unit/integration tests with a dev identity provider; no browser sign-in", WS("derives product, edition, role"))
I[62] = T(IR("claims a professional record once")); I[63] = T(IR("claims a professional record once")); I[64] = T(IR("claims a professional record once"), IR("rejects an expired or revoked claim"))
I[65] = T(WS("gives each selection its own context")); I[66] = T(WS("gives each selection its own context"))
I[67] = P("the contexts API offers facility and branch choices; no browser switch with a branch choice was exercised", IR("offers only the organisations, facilities and branches"))
I[68] = T(WS("rapid switching back")); I[69] = T(WS("throws away an answer")); I[70] = T(WS("partitions storage")); I[71] = T(WS("partitions storage"))
I[72] = T(QI(72), IR("stops a revoked or suspended membership")); I[73] = T(QI(73)); I[74] = T(QI(74)); I[75] = T(QI(75))
I[76] = T(QI(76), WS("personal patient context"))
I[77] = T(QI(77)); I[78] = T(QI(78)); I[79] = T(QI(79)); I[80] = T(QI(80), PR("twelve concurrent bookings")); I[81] = T(QI(81)); I[82] = T(QI(82))
I[83] = T(PR("retries are one hold")); I[84] = T(PR("retries are one hold")); I[85] = T(QI(85), PR("retries are one hold")); I[86] = T(QI(86), PR("retries are one hold"))
I[87] = T(PR("keeps travel time between facilities"))
I[88] = P("instants are stored and compared in UTC; local-time presentation and daylight changes are not exercised", PR("keeps travel time between facilities"))
I[89] = P("a mock calendar only; no real external connector", f("professional-round2", "a mock external calendar"))
I[90] = T(PR("shows another organisation busy time only"))
I[91] = N("the registry runs in the same process; there is no outage injection point")
I[92] = P("a silent product source makes surgery fail closed; the scheduling service itself is not taken down", PR("a product writes only its own sources"))
I[93] = P("a booking made while disconnected is recorded afterwards; the standalone product's own booking is not exercised", PR("a product writes only its own sources"))
I[94] = T(PR("a product writes only its own sources")); I[95] = T(PR("a product writes only its own sources"), PR("shows another organisation busy time only"))
I[96] = T(QI(96)); I[97] = T(QI(97))
I[98] = P("the ledger accepts an agency-sourced earning; no agency domain writes one yet", QI(98))
I[99] = N("an earnings feed for products now exists; no telemedicine source writes to it")
I[100] = T(QI(100))
I[101] = P("organisation views show only that organisation's entries; clinic revenue is never written as personal income by any source today", PR("keeps personal and organisation money apart"))
I[102] = T(PR("keeps personal and organisation money apart")); I[103] = T(QI(103))
I[104] = P("per-currency sum over an organisation and its facilities; no currency conversion or intercompany elimination", f("q-coordination", "[I-104]"))
I[105] = T(RA("layers 11, 12")); I[106] = T(RA("51/54/55")); I[107] = T(QS(127)); I[108] = T(RA("52/53"))
I[109] = N("the case trace resolves the canonical id when it is read; no test merges an organisation that already has financial records")
I[110] = T(QS(60)); I[111] = T(RA("layers 3/8/15")); I[112] = T(RA("layer 7"))
I[113] = P("a payment for the wrong case, amount or currency is refused; there is no wrong-organisation field to send", CL("settlement happens only through Kiorly Pay"))
I[114] = T(SIM)
I[115] = T(PR("publishes one profile")); I[116] = T(PR("publishes one profile"))
I[117] = P("several agencies offer one surgeon; offers are not shown on the professional profile", QS(37))
I[118] = T(PR("publishes one profile"))
I[119] = T(f("professional-round2", "a patient reviews the hospital")); I[120] = T(f("q-coordination", "[I-120]"))
I[121] = T(f("q-coordination", "[I-121]"))
I[122] = T(PR("publishes one profile"))
I[123] = P("dry run and apply are asserted on organisations; no practitioner batch is migrated", IC("discovers and dry-runs"))
I[124] = T(IC("discovers and dry-runs")); I[125] = T(IC("discovers and dry-runs"), IC("merges only with a second reviewer"))
I[126] = T(IC("discovers and dry-runs")); I[127] = T(IC("discovers and dry-runs"))
I[128] = T(QI(128)); I[129] = T(QI(129)); I[130] = T(QS(124)); I[131] = P("database failure inside the transaction, not a killed process", QI(131))
I[132] = N("identity events are record-only: no consumer receives them"); I[133] = N("identity events are record-only: no consumer receives them")
I[134] = T(QI(134), IR("stops a revoked or suspended membership")); I[135] = T(QI(135)); I[136] = {"tests": [f("dr-restore", "restore")]}
I[137] = N("a rollback drill needs a deployment; not authorised in this pass")
I[138] = N("not implemented: one region; there is no residency boundary to attack")
I[139] = T(QI(139), MT_ISO)
I[140] = P("an exact-key resolver answers a product; no new product was integrated end to end", IC("answers a product resolver"))

def titles(path, first, last):
    """Titles from the founder's programme (kept outside the public repository)."""
    out, want = {}, first
    for line in open(path, encoding="utf-8"):
        s = line.strip()
        if s.startswith("%d. " % want):
            out[want] = s.split(". ", 1)[1].rstrip(".")
            want += 1
            if want > last: break
    assert len(out) == last - first + 1, (path, len(out))
    return out

def main():
    out_dir, reports = sys.argv[1], sys.argv[2:]
    ran = {}
    for rep in reports:
        for suite in json.load(open(rep))["testResults"]:
            path = suite.get("name") or suite.get("testFilePath")
            stem = os.path.basename(path)
            if "kiorex-account" in path or "qual-account" in path: stem = "workspace " + stem
            for a in suite["assertionResults"]:
                ran[(stem, a["fullName"])] = a["status"]
    progs = os.environ["PROGRAMMES_DIR"]
    registers = [
        ("S", S, titles(progs + "/SURGICAL_MEDICAL_TOURISM_V2.md", 1, 0) if False else None, "SURGICAL_MEDICAL_TOURISM_V2.md", "PART 32", "COMPLETE_SURGICAL_V2_E2E_RESULTS.json", 145),
        ("I", I, None, "UNIVERSAL_IDENTITY_FRAMEWORK_V1.md", "PART 27", "COMPLETE_UNIVERSAL_IDENTITY_E2E_RESULTS.json", 140),
    ]
    for prefix, reg, _, src, part, name, count in registers:
        lines = open(progs + "/" + src, encoding="utf-8").read().split("\n")
        start = next(i for i, l in enumerate(lines) if l.strip().startswith(part))
        tmp = os.path.join(out_dir, ".titles")
        open(tmp, "w", encoding="utf-8").write("\n".join(lines[start:]))
        t = titles(tmp, 1, count); os.remove(tmp)
        missing = [i for i in range(1, count + 1) if i not in reg]
        assert not missing, (prefix, missing)
        rows, totals = [], {}
        for i in range(1, count + 1):
            d = reg[i]
            row = {"id": "%s-%03d" % (prefix, i), "scenario": t[i]}
            if "not_run" in d:
                row.update(result="NOT_RUN", note=d["not_run"], evidence=[])
            else:
                ev = []
                for stem, sub in d["tests"]:
                    hits = [(k, v) for k, v in ran.items() if k[0].startswith(stem) and sub in k[1]]
                    if not hits: ev.append({"file": stem, "test": sub, "status": "missing"})
                    for (fn, tn), st in hits: ev.append({"file": fn, "test": tn, "status": st})
                sts = {e["status"] for e in ev}
                if "failed" in sts: res = "FAIL"
                elif sts - {"passed"}: res = "SKIPPED"
                else: res = "PASS_PARTIAL" if "partial" in d else "PASS"
                row.update(result=res, evidence=ev)
                if "partial" in d: row["note"] = d["partial"]
            totals[row["result"]] = totals.get(row["result"], 0) + 1
            rows.append(row)
        json.dump({"programme": src.replace(".md", ""), "scenarios": count, "totals": totals,
                   "method": "result computed from test runner reports; synthetic data; local PostgreSQL; evidence level FIXTURE_TESTED at most",
                   "results": rows}, open(os.path.join(out_dir, name), "w"), indent=1, ensure_ascii=False)
        print(name, totals)

# Gap-closing tests (qual/signed-in-browsers). Later entries replace the earlier note for the same scenario.
GR = lambda i: f("q-gaps-revenue", "[%s]" % i); GI = lambda i: f("q-gaps-identity", "[%s]" % i); CR = lambda i: f("q-crash", "[%s]" % i)
S[50] = T(GR("S-050"), RA("layers 11, 12")); S[60] = T(GR("S-060"), QS(60)); S[69] = T(GR("S-069")); S[78] = T(GR("S-078"))
S[88] = P("the checkout and its payer checks; merchant account routing at a real provider is not exercised", GR("S-088"))
S[139] = P("the outage is injected in process; no real provider", GR("S-139"))
S[109] = T(GI("S-109"), QS(109))
for i in (130, 131, 132): S[i] = T(CR("S-%d" % i))
I[109] = T(GR("I-109")); I[123] = T(GI("I-123"), IC("discovers and dry-runs")); I[131] = T(CR("I-131"), QI(131))

main()
