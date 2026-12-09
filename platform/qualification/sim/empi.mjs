// Seeded synthetic identity population and matcher qualification. SYNTHETIC DATA ONLY.
// Ground truth is fixed at generation time (which query is which person), independently of the matcher under test.
// usage: node empi.mjs <population> [queries] [seed]   (env PI_DIST = path to @kiorex/patient-identity dist/index.js)
import { rng, pct } from "./rng.mjs";
import os from "node:os";

const PI = await import(process.env.PI_DIST ?? "../../../../kiorex-patient-identity/dist/index.js");

const MALE = [["محمد", "Mohamed", "Mohammed", "Muhammad"], ["أحمد", "Ahmed", "Ahmad"], ["محمود", "Mahmoud", "Mahmud"], ["مصطفى", "Mostafa", "Mustafa"], ["عمرو", "Amr", "Amro"], ["عمر", "Omar", "Omer"], ["يوسف", "Youssef", "Yousef", "Joseph"], ["إبراهيم", "Ibrahim", "Ebrahim"], ["خالد", "Khaled", "Khalid"], ["حسن", "Hassan", "Hasan"], ["حسين", "Hussein", "Hussain"], ["طارق", "Tarek", "Tariq"], ["شريف", "Sherif", "Sharif"], ["كريم", "Karim", "Kareem"], ["عبدالله", "Abdallah", "Abdullah"], ["ياسر", "Yasser", "Yaser"], ["وليد", "Walid", "Waleed"], ["هشام", "Hesham", "Hisham"], ["سامح", "Sameh"], ["مينا", "Mina"], ["بيتر", "Peter"], ["رامي", "Ramy", "Rami"], ["إسلام", "Islam", "Eslam"], ["زياد", "Ziad", "Zeyad"]];
const FEMALE = [["فاطمة", "Fatma", "Fatima", "Fatemah"], ["مريم", "Mariam", "Maryam", "Mariem"], ["نورهان", "Nourhan", "Norhan"], ["سارة", "Sara", "Sarah"], ["آية", "Aya", "Ayah"], ["منى", "Mona", "Mouna"], ["هبة", "Heba", "Hiba"], ["دينا", "Dina"], ["ياسمين", "Yasmin", "Yasmine"], ["شيماء", "Shaimaa", "Shimaa"], ["إيمان", "Eman", "Iman"], ["نادية", "Nadia"], ["رانيا", "Rania", "Ranya"], ["أسماء", "Asmaa", "Asma"], ["ندى", "Nada"], ["سلمى", "Salma"]];
const FAMILY = [["الشرقاوي", "Elsharkawy", "El Sharqawi"], ["السيد", "Elsayed", "El-Sayed"], ["عبدالرحمن", "Abdelrahman", "Abd El Rahman"], ["المصري", "Elmasry", "Al Masri"], ["حجازي", "Hegazy", "Hijazi"], ["النجار", "Elnaggar", "Al Najjar"], ["فهمي", "Fahmy", "Fahmi"], ["زكي", "Zaki"], ["رمضان", "Ramadan"], ["سليمان", "Soliman", "Suleiman"], ["عوض", "Awad"], ["منصور", "Mansour", "Mansur"], ["شاهين", "Shahin", "Shaheen"], ["البنا", "Elbanna"], ["قنديل", "Kandil", "Qandil"], ["الجمال", "Elgamal", "Al Gammal"], ["صبحي", "Sobhy", "Sobhi"], ["غنيم", "Ghoneim", "Ghonim"], ["خليل", "Khalil"], ["عزمي", "Azmy", "Azmi"], ["الدسوقي", "Eldesouky", "El Desouki"], ["مرسي", "Morsy", "Morsi"], ["بدوي", "Badawy", "Badawi"], ["نصار", "Nassar"]];

function makePerson(r, id, over = {}) {
  const sex = over.sex ?? (r.chance(0.5) ? "male" : "female");
  const first = r.pick(sex === "male" ? MALE : FEMALE), father = over.father ?? r.pick(MALE), family = over.family ?? r.pick(FAMILY);
  const dob = over.dob ?? `${r.int(1945, 2020)}-${String(r.int(1, 12)).padStart(2, "0")}-${String(r.int(1, 28)).padStart(2, "0")}`;
  const century = dob < "2000" ? "2" : "3";
  const nid = century + dob.slice(2, 4) + dob.slice(5, 7) + dob.slice(8) + "88" + String(r.int(0, 999)).padStart(3, "0") + String(sex === "male" ? 1 : 2) + String(r.int(0, 9));
  const v = (x) => x[1];
  return {
    parts: { first, father, family },
    rec: {
      id, sex, dob, nationalId: nid, nationalIdCountry: "EG",
      mobileE164: over.mobile ?? `+2010${String(r.int(0, 99999999)).padStart(8, "0")}`,
      nameAr: `${first[0]} ${father[0]} ${family[0]}`, nameEn: `${v(first)} ${v(father)} ${v(family)}`,
    },
  };
}

const latin = (r, p) => ["first", "father", "family"].map((k) => r.pick(p.parts[k].slice(1))).join(" ");
const typo = (r, s) => { const i = r.int(1, Math.max(1, s.length - 2)); return r.chance(0.5) ? s.slice(0, i) + s.slice(i + 1) : s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2); };

// TRUE duplicates: the same person registered again. Expected: surfaced for review (or verified when the national ID agrees).
const POSITIVE = {
  exactNid: (r, p) => ({ ...p.rec }),
  nidSpellingVariant: (r, p) => ({ ...p.rec, nameEn: latin(r, p), nameAr: undefined }),
  noNidArabicOnly: (r, p) => ({ nameAr: p.rec.nameAr, dob: p.rec.dob, sex: p.rec.sex, mobileE164: p.rec.mobileE164 }),
  noNidTranslit: (r, p) => ({ nameEn: latin(r, p), dob: p.rec.dob, sex: p.rec.sex, mobileE164: p.rec.mobileE164 }),
  noNidTypo: (r, p) => ({ nameEn: typo(r, p.rec.nameEn), dob: p.rec.dob, sex: p.rec.sex, mobileE164: p.rec.mobileE164 }),
  noNidNewPhone: (r, p) => ({ nameEn: latin(r, p), dob: p.rec.dob, sex: p.rec.sex, mobileE164: `+2012${String(r.int(0, 99999999)).padStart(8, "0")}` }),
  noNidDobTransposed: (r, p) => { const [y, m, d] = p.rec.dob.split("-"); return { nameEn: p.rec.nameEn, dob: Number(d) <= 12 && d !== m ? `${y}-${d}-${m}` : p.rec.dob, sex: p.rec.sex, mobileE164: p.rec.mobileE164 }; },
};
// DIFFERENT people that look alike. Expected: never VERIFIED_EXISTING.
const NEGATIVE = {
  stranger: (r) => unique(makePerson(r, "q")).rec,
  twin: (r, p) => unique(makePerson(r, "q", { sex: p.rec.sex, father: p.parts.father, family: p.parts.family, dob: p.rec.dob, mobile: p.rec.mobileE164 })).rec,
  siblingSharedPhone: (r, p) => unique(makePerson(r, "q", { father: p.parts.father, family: p.parts.family, mobile: p.rec.mobileE164 })).rec,
  recycledPhone: (r, p) => unique(makePerson(r, "q", { mobile: p.rec.mobileE164 })).rec,
  namesakeSameDob: (r, p) => { const q = unique(makePerson(r, "q", { sex: p.rec.sex, dob: p.rec.dob })).rec; return { ...q, nameAr: p.rec.nameAr, nameEn: p.rec.nameEn }; },
  nidTypedWrong: (r, p) => ({ ...unique(makePerson(r, "q")).rec, nationalId: p.rec.nationalId }),
};

const N = Number(process.argv[2] ?? 10000), Q = Number(process.argv[3] ?? 4000), seed = Number(process.argv[4] ?? 20261209);
const r = rng(seed);
const t0 = performance.now();
const pop = [];
const issued = new Set();
const unique = (p) => { while (issued.has(p.rec.nationalId)) p.rec.nationalId = p.rec.nationalId.slice(0, 9) + String(r.int(0, 99999)).padStart(5, "0"); issued.add(p.rec.nationalId); return p; };
for (let i = 0; i < N; i++) {
  const p = unique(makePerson(r, `P${i}`));
  // households: 8% of records reuse an earlier phone, as real families do
  if (i > 10 && r.chance(0.08)) p.rec.mobileE164 = pop[r.int(0, i - 1)].rec.mobileE164;
  pop.push(p);
}
// BLOCKING is this harness's candidate generation (NOT product code): nid, phone, dob, so its recall is reported separately.
const idx = { nid: new Map(), phone: new Map(), dob: new Map() };
const put = (m, k, v) => { if (!k) return; const a = m.get(k); a ? a.push(v) : m.set(k, [v]); };
pop.forEach((p) => { put(idx.nid, p.rec.nationalId, p); put(idx.phone, p.rec.mobileE164, p); put(idx.dob, p.rec.dob, p); });
const genMs = performance.now() - t0;

const kinds = [...Object.keys(POSITIVE).map((k) => [k, true]), ...Object.keys(NEGATIVE).map((k) => [k, false])];
const stats = Object.fromEntries(kinds.map(([k, pos]) => [k, { positive: pos, n: 0, blockedTrue: 0, verified: 0, possible: 0, conflict: 0, none: 0, verifiedWrongPerson: 0 }]));
const lat = [];
let comparisons = 0, matchMs = 0;
for (let i = 0; i < Q; i++) {
  const [kind, positive] = kinds[i % kinds.length];
  const target = pop[r.int(0, N - 1)];
  const q = (positive ? POSITIVE : NEGATIVE)[kind](r, target);
  q.id = "q";
  const s = performance.now();
  const cands = new Set([...(idx.nid.get(q.nationalId) ?? []), ...(idx.phone.get(q.mobileE164) ?? []), ...(idx.dob.get(q.dob) ?? [])]);
  const res = PI.rankCandidates(q, [...cands].map((c) => c.rec));
  const ms = performance.now() - s;
  lat.push(ms); matchMs += ms; comparisons += cands.size;
  const st = stats[kind]; st.n++;
  const mine = res.find((x) => x.candidateId === target.rec.id);
  if (positive) {
    if (mine) st.blockedTrue++;
    const o = mine?.outcome;
    o === "VERIFIED_EXISTING" ? st.verified++ : o === "POSSIBLE_MATCH" ? st.possible++ : o === "CONFLICT" ? st.conflict++ : st.none++;
  } else {
    const top = res[0]?.outcome;
    top === "VERIFIED_EXISTING" ? st.verified++ : top === "POSSIBLE_MATCH" ? st.possible++ : top === "CONFLICT" ? st.conflict++ : st.none++;
  }
  if (process.env.EXPLAIN && positive && !(mine && ["VERIFIED_EXISTING", "POSSIBLE_MATCH", "CONFLICT"].includes(mine.outcome))) { console.error(kind, JSON.stringify({ q, target: target.rec, mine })); }
  // a VERIFIED verdict on anyone other than the true person is the critical error
  st.verifiedWrongPerson += res.filter((x) => x.outcome === "VERIFIED_EXISTING" && !(positive && x.candidateId === target.rec.id)).length;
}
const sum = (f) => Object.values(stats).reduce((a, s) => a + f(s), 0);
const surfaced = (s) => s.verified + s.possible + s.conflict;
const tp = sum((s) => (s.positive ? surfaced(s) : 0)), fp = sum((s) => (s.positive ? 0 : surfaced(s)));
const REVIEW_IS_CORRECT = new Set(["namesakeSameDob", "nidTypedWrong"]);
const unintended = Object.entries(stats).filter(([k, s]) => !s.positive && !REVIEW_IS_CORRECT.has(k));
const positives = sum((s) => (s.positive ? s.n : 0)), negatives = sum((s) => (s.positive ? 0 : s.n));
lat.sort((a, b) => a - b);
console.log(JSON.stringify({
  harness: "empi", seed, population: N, queries: Q, library: `@kiorex/patient-identity ${PI.PATIENT_IDENTITY_VERSION}`,
  machine: `${os.cpus()[0].model}, ${os.cpus().length} cores, node ${process.version} (single thread, laptop, NOT production capacity)`,
  critical_verifiedWrongPerson: sum((s) => s.verifiedWrongPerson),
  reviewSurface: { recall: +(tp / positives).toFixed(4), precision: +(tp / (tp + fp)).toFixed(4), falsePositiveRate: +(fp / negatives).toFixed(4), unintendedReviewRate: +(unintended.reduce((a, [, s]) => a + surfaced(s), 0) / unintended.reduce((a, [, s]) => a + s.n, 0)).toFixed(4), reviewIsCorrectFor: [...REVIEW_IS_CORRECT], note: "positive = true person surfaced (verified, possible or conflict); negative surfaced = a human review was raised for a different person" },
  byScenario: stats,
  timing: { generateMs: Math.round(genMs), queryP50ms: +pct(lat, 50).toFixed(3), queryP95ms: +pct(lat, 95).toFixed(3), queryP99ms: +pct(lat, 99).toFixed(3), comparisonsPerSecond: Math.round(comparisons / (matchMs / 1000)), meanCandidates: +(comparisons / Q).toFixed(1) },
}, null, 1));
