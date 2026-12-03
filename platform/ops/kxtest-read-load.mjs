// light read-only load: node load.mjs <concurrency> <seconds> ; stops early if error rate > 5% after 200 requests
const [C, SECS] = [Number(process.argv[2] ?? 10), Number(process.argv[3] ?? 180)];
const groups = {
  "api health (origin: platform, pharmacy, lab)": ["https://api.test.kiorex.com/api/v1/health/ready","https://pharmacies.test.kiorly.com/api/v1/health/ready","https://labs.test.kiorly.com/api/v1/health/ready","https://api.test.kiorex.com/api/v1/health/live"],
  "passport discovery (origin)": ["https://passport.test.kiorex.com/.well-known/openid-configuration"],
  "public pages (CDN)": ["https://test.kiorex.com/","https://test.kiorex.com/login","https://pharmacies.test.kiorly.com/login","https://labs.test.kiorly.com/login","https://test.kiorly.com/en/","https://test.kiorly.com/ar/"],
};
const all = Object.entries(groups).flatMap(([g, us]) => us.map((u) => [g, u]));
const res = {}; let n = 0, errs = 0, stop = false; const end = Date.now() + SECS * 1000; const codes = {};
async function worker(w) {
  let i = w;
  while (!stop && Date.now() < end) {
    const [g, u] = all[i++ % all.length]; const t = performance.now(); let ok = false, code = 0;
    try { const r = await fetch(u, { signal: AbortSignal.timeout(10000), headers: { "user-agent": "kx-gatef-load/1" } }); await r.arrayBuffer(); code = r.status; ok = r.status === 200; } catch { code = 0; }
    const ms = performance.now() - t; (res[g] ??= []).push([ms, ok]); codes[code] = (codes[code] ?? 0) + 1; n++; if (!ok) errs++;
    if (n >= 200 && errs / n > 0.05) { stop = true; console.log("STOPPED: error rate above 5%"); }
  }
}
const t0 = Date.now(); await Promise.all(Array.from({ length: C }, (_, w) => worker(w))); const dur = (Date.now() - t0) / 1000;
const pct = (a, p) => a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))].toFixed(0);
const line = (name, rs) => { const a = rs.map((x) => x[0]).sort((x, y) => x - y); const e = rs.filter((x) => !x[1]).length; return `| ${name} | ${rs.length} | ${pct(a,50)} | ${pct(a,95)} | ${pct(a,99)} | ${a[a.length-1].toFixed(0)} | ${(100*e/rs.length).toFixed(2)}% |`; };
console.log(`concurrency=${C} duration_s=${dur.toFixed(0)} requests=${n} rate=${(n/dur).toFixed(1)}/s status_codes=${JSON.stringify(codes)}`);
console.log("| Group | Requests | P50 ms | P95 ms | P99 ms | Max ms | Errors |\n|---|---|---|---|---|---|---|");
for (const [g, rs] of Object.entries(res)) console.log(line(g, rs));
console.log(line("all", Object.values(res).flat()));
