// S25 route planner for home visits (Nurse) and deliveries (Pharmacy): orders the day's stops for each staff member, respecting visit time windows,
// service durations and shift hours, and returns the travel legs for a list or map view. Travel times come from a TravelMatrixPort; the only implementation
// here is a straight-line estimate (haversine x road factor at an average speed), so plans are labelled ESTIMATED until a maps provider is approved.
// Deterministic: the same input gives the same plan. Stops carry an address reference and coordinates, never a patient name.

export interface GeoPoint { lat: number; lng: number }
export interface Stop { stopRef: string; at: GeoPoint; serviceMinutes: number; window?: { from: number; to: number }; priority?: number; requiresSkill?: string }
export interface Worker { workerRef: string; start: GeoPoint; end?: GeoPoint; shift: { from: number; to: number }; skills?: string[]; maxStops?: number }
/** Minutes of the day (0..1440) for windows and shifts; the product converts from the organisation's local time. */
export interface TravelMatrixPort { minutes(points: GeoPoint[]): Promise<number[][]>; basis: "ESTIMATED" | "PROVIDER" }

const R = 6_371_000;
export function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const rad = (d: number) => (d * Math.PI) / 180; const dLat = rad(b.lat - a.lat); const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** Straight-line estimate: distance x roadFactor at speedKmh, rounded up to whole minutes. */
export function estimatedMatrix(roadFactor = 1.4, speedKmh = 25): TravelMatrixPort {
  return { basis: "ESTIMATED", minutes: async (pts) => pts.map((a) => pts.map((b) => (a === b ? 0 : Math.ceil(((haversineMeters(a, b) * roadFactor) / 1000 / speedKmh) * 60)))) };
}

export interface Visit { stopRef: string; arrive: number; start: number; finish: number; travelMinutes: number; waitMinutes: number }
export interface Route { workerRef: string; visits: Visit[]; returnTravelMinutes: number; endsAt: number; travelMinutes: number }
export interface Plan { routes: Route[]; unassigned: Array<{ stopRef: string; reason: "NO_SKILL" | "WINDOW" | "SHIFT" | "CAPACITY" }>; basis: TravelMatrixPort["basis"] }

const validWin = (w: { from: number; to: number }) => Number.isInteger(w.from) && Number.isInteger(w.to) && w.from >= 0 && w.to <= 1440 && w.from <= w.to;

/** Simulate one worker's ordered route; null when a window or the shift end is broken. */
function simulate(order: number[], wi: number, workers: Worker[], stops: Stop[], m: number[][], nStops: number): Route | null {
  const w = workers[wi]!; const startIdx = nStops + wi * 2; const endIdx = startIdx + 1;
  let clock = w.shift.from; let pos = startIdx; let travel = 0; const visits: Visit[] = [];
  for (const si of order) {
    const s = stops[si]!; const tt = m[pos]![si]!; const arrive = clock + tt; const start = Math.max(arrive, s.window?.from ?? 0);
    if (s.window && start > s.window.to) return null;
    const finish = start + s.serviceMinutes; visits.push({ stopRef: s.stopRef, arrive, start, finish, travelMinutes: tt, waitMinutes: start - arrive });
    travel += tt; clock = finish; pos = si;
  }
  const back = m[pos]![endIdx]!; if (clock + back > w.shift.to) return null;
  return { workerRef: w.workerRef, visits, returnTravelMinutes: back, endsAt: clock + back, travelMinutes: travel + back };
}

/**
 * Plans the day: stops in priority order (then earliest window end) are inserted at the cheapest feasible position of any eligible worker (cheapest insertion),
 * then each route is improved by 2-opt moves that keep every window. Stops that fit nobody are returned with the reason, never silently dropped.
 */
export async function planRoutes(workers: Worker[], stops: Stop[], matrix: TravelMatrixPort): Promise<Plan> {
  for (const s of stops) { if (!Number.isInteger(s.serviceMinutes) || s.serviceMinutes < 0) throw new Error(`${s.stopRef}: serviceMinutes`); if (s.window && !validWin(s.window)) throw new Error(`${s.stopRef}: window`); }
  for (const w of workers) if (!validWin(w.shift)) throw new Error(`${w.workerRef}: shift`);
  const pts: GeoPoint[] = [...stops.map((s) => s.at), ...workers.flatMap((w) => [w.start, w.end ?? w.start])];
  const m = await matrix.minutes(pts);
  const n = stops.length; const orders: number[][] = workers.map(() => []); const unassigned: Plan["unassigned"] = [];
  const cost = (wi: number, o: number[]) => simulate(o, wi, workers, stops, m, n)?.travelMinutes ?? Infinity;
  const queue = stops.map((_, i) => i).sort((a, b) => (stops[b]!.priority ?? 0) - (stops[a]!.priority ?? 0) || (stops[a]!.window?.to ?? 1440) - (stops[b]!.window?.to ?? 1440) || (stops[a]!.stopRef < stops[b]!.stopRef ? -1 : 1));
  for (const si of queue) {
    const s = stops[si]!; let best: { wi: number; pos: number; delta: number } | null = null; let anySkill = false; let anyCap = false;
    for (let wi = 0; wi < workers.length; wi++) {
      const w = workers[wi]!; if (s.requiresSkill && !w.skills?.includes(s.requiresSkill)) continue; anySkill = true;
      if (w.maxStops !== undefined && orders[wi]!.length >= w.maxStops) continue; anyCap = true;
      const base = cost(wi, orders[wi]!);
      for (let p = 0; p <= orders[wi]!.length; p++) { const o = [...orders[wi]!.slice(0, p), si, ...orders[wi]!.slice(p)]; const c = cost(wi, o); if (c === Infinity) continue; const d = c - base; if (!best || d < best.delta) best = { wi, pos: p, delta: d }; }
    }
    if (best) orders[best.wi]!.splice(best.pos, 0, si);
    else unassigned.push({ stopRef: s.stopRef, reason: !anySkill ? "NO_SKILL" : !anyCap ? "CAPACITY" : s.window ? "WINDOW" : "SHIFT" });
  }
  for (let wi = 0; wi < workers.length; wi++) { // 2-opt, first improvement, bounded
    let o = orders[wi]!; let improved = true; let rounds = 0;
    while (improved && rounds++ < 50) { improved = false; for (let i = 0; i < o.length - 1 && !improved; i++) for (let k = i + 1; k < o.length && !improved; k++) { const c = [...o.slice(0, i), ...o.slice(i, k + 1).reverse(), ...o.slice(k + 1)]; if (cost(wi, c) < cost(wi, o)) { o = c; improved = true; } } }
    orders[wi] = o;
  }
  const routes = workers.map((_, wi) => simulate(orders[wi]!, wi, workers, stops, m, n)!).filter((r) => r.visits.length > 0);
  return { routes, unassigned, basis: matrix.basis };
}
