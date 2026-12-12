import type { ProviderKind, ProviderLifecycle, TrustEnvironment } from "./digital-trust-types.ts";
import { lifecycleAtLeast } from "./digital-trust-types.ts";

/**
 * Provider lifecycle with maker-checker transitions and the production gate (DT-11, spec scenario 31). Pure: callers persist the returned record.
 */
const FORWARD: Partial<Record<ProviderLifecycle, ProviderLifecycle[]>> = {
  NOT_CONFIGURED: ['MOCK_ONLY', 'SANDBOX_CONFIGURED'],
  MOCK_ONLY: ['NOT_CONFIGURED', 'SANDBOX_CONFIGURED'],
  SANDBOX_CONFIGURED: ['SANDBOX_VERIFIED', 'MOCK_ONLY'],
  SANDBOX_VERIFIED: ['SECURITY_REVIEWED'],
  SECURITY_REVIEWED: ['COMMERCIALLY_APPROVED'],
  COMMERCIALLY_APPROVED: ['REGULATORILY_APPROVED'],
  REGULATORILY_APPROVED: ['PRODUCTION_READY'],
  PRODUCTION_READY: ['PRODUCTION_ENABLED'],
  /** A suspended provider re-enters only at a review point, never straight back to enabled. */
  SUSPENDED: ['SANDBOX_CONFIGURED', 'SECURITY_REVIEWED', 'PRODUCTION_READY'],
};
/** Furthest state an adapter kind may ever reach: a mock never leaves MOCK_ONLY, a sandbox adapter never passes SECURITY_REVIEWED. */
const CEILING: Record<ProviderKind, ProviderLifecycle> = { MOCK: 'MOCK_ONLY', SANDBOX: 'SECURITY_REVIEWED', PRODUCTION: 'PRODUCTION_ENABLED' };
const ORDER: ProviderLifecycle[] = ['NOT_CONFIGURED', 'MOCK_ONLY', 'SANDBOX_CONFIGURED', 'SANDBOX_VERIFIED', 'SECURITY_REVIEWED', 'COMMERCIALLY_APPROVED', 'REGULATORILY_APPROVED', 'PRODUCTION_READY', 'PRODUCTION_ENABLED'];

export interface ProviderRecord { providerId: string; kind: ProviderKind; lifecycle: ProviderLifecycle; history: LifecycleEvent[]; /** where it was before SUSPENDED */ suspendedFrom?: ProviderLifecycle }
export interface LifecycleEvent { from: ProviderLifecycle; to: ProviderLifecycle; maker: string; checker?: string; reason: string; at: string }
export interface TransitionRequest { to: ProviderLifecycle; maker: string; checker?: string; reason: string; at: string }
export type TransitionResult = { ok: true; record: ProviderRecord } | { ok: false; code: 'ILLEGAL_TRANSITION' | 'CHECKER_REQUIRED' | 'SAME_PERSON' | 'KIND_CEILING' | 'REASON_REQUIRED' | 'TERMINAL'; message: string };

export const newProviderRecord = (providerId: string, kind: ProviderKind): ProviderRecord => ({ providerId, kind, lifecycle: 'NOT_CONFIGURED', history: [] });

/** Every transition needs a reason; every one except SUSPENDED needs a second, different person (maker-checker). Suspending is a safety stop and may be done by one person. */
export function transition(rec: ProviderRecord, req: TransitionRequest): TransitionResult {
  const from = rec.lifecycle;
  if (from === 'DECOMMISSIONED') return { ok: false, code: 'TERMINAL', message: 'DECOMMISSIONED is final' };
  if (!req.reason.trim()) return { ok: false, code: 'REASON_REQUIRED', message: 'a reason is required' };
  const safetyStop = req.to === 'SUSPENDED' || req.to === 'DECOMMISSIONED';
  const allowed = safetyStop || (FORWARD[from] ?? []).includes(req.to);
  if (!allowed) return { ok: false, code: 'ILLEGAL_TRANSITION', message: `${from} -> ${req.to} is not allowed` };
  if (req.to === 'SUSPENDED' && from === 'SUSPENDED') return { ok: false, code: 'ILLEGAL_TRANSITION', message: 'already suspended' };
  const ceilingIdx = ORDER.indexOf(CEILING[rec.kind]); const toIdx = ORDER.indexOf(req.to);
  if (toIdx > ceilingIdx) return { ok: false, code: 'KIND_CEILING', message: `a ${rec.kind} adapter cannot reach ${req.to}` };
  if (!safetyStop || req.to === 'DECOMMISSIONED') {
    if (!req.checker) return { ok: false, code: 'CHECKER_REQUIRED', message: 'a second approver is required' };
    if (req.checker === req.maker) return { ok: false, code: 'SAME_PERSON', message: 'maker and checker must differ' };
  }
  const ev: LifecycleEvent = { from, to: req.to, maker: req.maker, checker: req.checker, reason: req.reason, at: req.at };
  return { ok: true, record: { ...rec, lifecycle: req.to, suspendedFrom: req.to === 'SUSPENDED' ? from : undefined, history: [...rec.history, ev] } };
}

export interface UseDecision { ok: boolean; code?: 'MOCK_IN_PRODUCTION' | 'SANDBOX_IN_PRODUCTION' | 'NOT_PRODUCTION_ENABLED' | 'SUSPENDED' | 'DECOMMISSIONED' | 'NOT_CONFIGURED' | 'PRODUCTION_PROVIDER_IN_NONPROD' | 'LIFECYCLE_TOO_LOW'; message?: string }
/** Production gate (scenario 31). In prod only a PRODUCTION kind adapter in PRODUCTION_ENABLED is usable; a mock or sandbox adapter is refused whatever its lifecycle says (fail closed).
 *  Outside prod: a mock needs MOCK_ONLY or higher, a sandbox adapter needs SANDBOX_CONFIGURED or higher, and a production adapter is not used (no real signing from dev/test/staging). */
export function checkProviderUsable(p: { kind: ProviderKind; lifecycle: ProviderLifecycle }, environment: TrustEnvironment): UseDecision {
  if (p.lifecycle === 'DECOMMISSIONED') return { ok: false, code: 'DECOMMISSIONED' };
  if (p.lifecycle === 'SUSPENDED') return { ok: false, code: 'SUSPENDED' };
  if (p.lifecycle === 'NOT_CONFIGURED') return { ok: false, code: 'NOT_CONFIGURED' };
  if (environment === 'prod') {
    if (p.kind === 'MOCK') return { ok: false, code: 'MOCK_IN_PRODUCTION', message: 'mock provider refused in production' };
    if (p.kind === 'SANDBOX') return { ok: false, code: 'SANDBOX_IN_PRODUCTION', message: 'sandbox provider refused in production' };
    if (p.lifecycle !== 'PRODUCTION_ENABLED') return { ok: false, code: 'NOT_PRODUCTION_ENABLED', message: `lifecycle ${p.lifecycle} is below PRODUCTION_ENABLED` };
    return { ok: true };
  }
  if (p.kind === 'PRODUCTION') return { ok: false, code: 'PRODUCTION_PROVIDER_IN_NONPROD', message: 'a production adapter is not used outside production' };
  const min: ProviderLifecycle = p.kind === 'MOCK' ? 'MOCK_ONLY' : 'SANDBOX_CONFIGURED';
  if (!lifecycleAtLeast(p.lifecycle, min)) return { ok: false, code: 'LIFECYCLE_TOO_LOW' };
  return { ok: true };
}
/** Throwing form for start-up wiring: configuration that selects a mock or sandbox in prod must stop the process, not degrade. */
export function assertProviderUsable(p: { providerId?: string; kind: ProviderKind; lifecycle: ProviderLifecycle }, environment: TrustEnvironment): void {
  const d = checkProviderUsable(p, environment); if (!d.ok) throw new Error(`DIGITAL_TRUST_PROVIDER_REFUSED:${d.code}:${p.providerId ?? ''}`);
}
