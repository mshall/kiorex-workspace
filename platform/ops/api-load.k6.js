// Gate F local API load: Pharmacy API (dist) on 127.0.0.1:3199 against a throwaway Postgres with synthetic seed data. Authenticated search reads.
// Run: k6 run -e VUS=100 -e DUR=60s api-load.k6.js   (never point BASE at anything but 127.0.0.1)
import http from "k6/http"; import { check } from "k6";
const BASE = "http://127.0.0.1:3199/api/v1";
export const options = { vus: +__ENV.VUS || 100, duration: __ENV.DUR || "60s", thresholds: { http_req_duration: ["p(95)<300"], http_req_failed: ["rate<0.01"] }, summaryTrendStats: ["avg", "med", "p(95)", "p(99)", "max"] };
export function setup() {
  const r = http.post(`${BASE}/auth/login`, JSON.stringify({ email: "owner@demo.kiorly.local", password: "Demo@12345" }), { headers: { "content-type": "application/json" } });
  return { t: r.json("accessToken") };
}
const QS = ["par", "ibu", "amox", "cef", "met", "ator", "oma", "lor"];
export default function (d) {
  const q = QS[Math.floor(Math.random() * QS.length)];
  const r = http.get(`${BASE}/catalogue/drugs?q=${q}`, { headers: { authorization: `Bearer ${d.t}` } });
  check(r, { "200": (x) => x.status === 200 }); if (r.status !== 200) console.error("ST " + r.status + " " + String(r.body).slice(0, 80));
}
