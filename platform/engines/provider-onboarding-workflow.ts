// E09 durable onboarding workflow (ADR-109, OB-01/OB-09 engine side): a versioned state machine over the application, kept apart from per-task state,
// with parallel tasks and dependencies, idempotent commands, optimistic concurrency through a store port, workflow-version migration and compensation.
// Persistence-agnostic: products and the platform supply the store (MemoryOnboardingStore is the reference). Pure rules; no I/O, no clock reads.
//
// Safety rules enforced here, whatever the caller does:
//   - a task is VERIFIED only by a PERSON (never by OCR, AI, a fixture or a registry answer alone) and only once its dependencies are VERIFIED;
//   - ACTIVATED needs the activation decision's gate(s) open: every mandatory requirement VERIFIED, PRODUCTION verification, no BLOCK, no manual review;
//   - a credential that expires or is revoked after activation RESTRICTS only the capabilities it backs (never a whole-organisation suspension).
import { activationDecision, assessRisk, requirementsFor, type ApplicationStatus, type CountryPolicyPack, type OperatingMode, type OrganizationType, type ProviderApplicationDraft, type TaskStatus, type VerificationMode, type VerticalKind } from "./provider-onboarding.ts";

export const WORKFLOW_ID = "provider-onboarding";
export interface WorkflowDefinition {
  id: typeof WORKFLOW_ID; version: number;
  transitions: Partial<Record<ApplicationStatus, ApplicationStatus[]>>;
  /** How records of the previous version map onto this one (statuses renamed or merged). */
  migratesFrom?: { version: number; statusMap: Partial<Record<ApplicationStatus, ApplicationStatus>> };
}
const T: Partial<Record<ApplicationStatus, ApplicationStatus[]>> = {
  DRAFT: ["AWAITING_SUBMISSION", "SUBMITTED", "WITHDRAWN", "EXPIRED"],
  AWAITING_SUBMISSION: ["SUBMITTED", "WITHDRAWN", "EXPIRED"],
  SUBMITTED: ["AWAITING_DOCUMENTS", "DOCUMENTS_PROCESSING", "AWAITING_VERIFICATION", "AWAITING_MANUAL_REVIEW", "REJECTED", "WITHDRAWN"],
  AWAITING_DOCUMENTS: ["DOCUMENTS_PROCESSING", "AWAITING_PROVIDER_ACTION", "WITHDRAWN", "EXPIRED"],
  DOCUMENTS_PROCESSING: ["AWAITING_VERIFICATION", "AWAITING_PROVIDER_ACTION", "AWAITING_MANUAL_REVIEW"],
  AWAITING_VERIFICATION: ["VERIFICATION_IN_PROGRESS", "AWAITING_MANUAL_REVIEW", "AWAITING_PROVIDER_ACTION"],
  VERIFICATION_IN_PROGRESS: ["AWAITING_MANUAL_REVIEW", "AWAITING_AGREEMENT", "AWAITING_PROVIDER_ACTION", "REJECTED"],
  AWAITING_PROVIDER_ACTION: ["DOCUMENTS_PROCESSING", "AWAITING_VERIFICATION", "AWAITING_AGREEMENT", "WITHDRAWN", "EXPIRED"],
  AWAITING_MANUAL_REVIEW: ["AWAITING_AGREEMENT", "AWAITING_PROVIDER_ACTION", "REJECTED", "RESTRICTED", "READY_FOR_ACTIVATION"],
  AWAITING_AGREEMENT: ["AWAITING_PAYMENT", "PROVISIONING", "REJECTED", "WITHDRAWN", "EXPIRED"],
  AWAITING_PAYMENT: ["PROVISIONING", "AWAITING_PROVIDER_ACTION", "REJECTED", "WITHDRAWN", "EXPIRED"],
  PROVISIONING: ["CONFIGURATION_IN_PROGRESS", "AWAITING_READINESS", "AWAITING_MANUAL_REVIEW"],
  CONFIGURATION_IN_PROGRESS: ["AWAITING_READINESS", "AWAITING_MANUAL_REVIEW"],
  AWAITING_READINESS: ["READY_FOR_ACTIVATION", "AWAITING_PROVIDER_ACTION"],
  READY_FOR_ACTIVATION: ["ACTIVATED", "RESTRICTED", "AWAITING_MANUAL_REVIEW"],
  ACTIVATED: ["RESTRICTED", "SUSPENDED"],
  RESTRICTED: ["ACTIVATED", "AWAITING_MANUAL_REVIEW", "SUSPENDED"],
  SUSPENDED: ["AWAITING_MANUAL_REVIEW", "RESTRICTED"],
  REJECTED: [], WITHDRAWN: [],
  EXPIRED: ["AWAITING_SUBMISSION"],
};
export const WORKFLOW_V1: WorkflowDefinition = { id: WORKFLOW_ID, version: 1, transitions: T };

export type VerifierKind = "PERSON" | "OCR" | "AI" | "FIXTURE" | "REGISTRY";
export interface TaskRecord {
  key: string; kind: "DOCUMENT" | "CREDENTIAL"; mandatory: boolean; dependsOn: string[]; status: TaskStatus;
  evidenceRefs: string[]; verifiedBy?: { kind: "PERSON"; ref: string; at: string }; expiresOn?: string;
  /** Capabilities this task backs (a credential's restriction narrows to these). */ capabilities: string[];
}
export interface HistoryEntry { at: string; by: string; kind: "APPLICATION" | "TASK" | "FACT" | "MIGRATION" | "COMPENSATION"; from?: string; to?: string; taskKey?: string; note?: string; idempotencyKey: string }
export interface Facts { agreementsSigned: boolean; subscriptionReady: boolean; payReady: boolean; workspaceProvisioned: boolean; marketplaceEligible: boolean }
export interface OnboardingRecord {
  applicationId: string; orgRef: string; countryCode: string; verticals: VerticalKind[]; organizationType: OrganizationType; operatingMode: OperatingMode;
  workflowVersion: number; policyVersion: string; verificationMode: VerificationMode; status: ApplicationStatus;
  tasks: Record<string, TaskRecord>; facts: Facts; riskSignals: string[]; duplicateScore?: number; ocrConfidenceMin?: number;
  restrictedCapabilities: string[]; pendingCompensations: string[];
  createdAt: string; lastActivityAt: string; expiresAt: string;
  /** Optimistic concurrency: the store refuses a save whose expected revision is stale. */ revision: number;
  /** Idempotency: the last 200 command keys applied. */ appliedKeys: string[];
  history: HistoryEntry[];
}

export class WorkflowError extends Error {
  readonly code: "ILLEGAL_TRANSITION" | "UNKNOWN_TASK" | "ILLEGAL_TASK_TRANSITION" | "DEPENDENCIES_UNMET" | "NOT_HUMAN_VERIFIED" | "ACTIVATION_GATES_CLOSED" | "NO_MIGRATION_PATH" | "UNMAPPED_STATUS" | "REVISION_CONFLICT" | "NOT_FOUND";
  readonly details: Record<string, unknown>;
  constructor(code: WorkflowError["code"], message: string, details: Record<string, unknown> = {}) { super(message); this.name = "WorkflowError"; this.code = code; this.details = details; }
}
const fail = (code: WorkflowError["code"], m: string, d: Record<string, unknown> = {}): never => { throw new WorkflowError(code, m, d); };

const TASK_NEXT: Record<TaskStatus, TaskStatus[]> = {
  NOT_REQUESTED: ["REQUIRED"], REQUIRED: ["SUBMITTED", "NOT_REQUESTED"], SUBMITTED: ["PROCESSING", "REJECTED", "SUBMITTED"],
  PROCESSING: ["VERIFIED", "UNVERIFIED", "INCONCLUSIVE", "REJECTED"], UNVERIFIED: ["SUBMITTED"], INCONCLUSIVE: ["SUBMITTED", "PROCESSING"],
  REJECTED: ["SUBMITTED"], VERIFIED: ["EXPIRED", "REVOKED", "SUPERSEDED"], EXPIRED: ["SUBMITTED"], REVOKED: ["SUBMITTED"], SUPERSEDED: [],
};

/** Capabilities a task backs, by vertical: a credential gap restricts only these (credential-led restriction, never a whole-organisation suspension). */
export function capabilitiesFor(key: string, kind: "DOCUMENT" | "CREDENTIAL", verticals: VerticalKind[]): string[] {
  if (key === "bank_proof") return ["payouts", "payment_acceptance"];
  if (key === "radiation" || key === "radiation_safety") return ["radiology.imaging"];
  if (/facility|commercial|tax_registration/.test(key)) return ["marketplace.listing"];
  if (kind === "CREDENTIAL" || /licence|syndicate/.test(key)) return verticals.map((v) => `${v.toLowerCase()}.clinical_services`);
  return [];
}

/** A new application record with its tasks from the resolved policy (credentials wait for their evidence documents). */
export function createRecord(i: { applicationId: string; orgRef: string; countryCode: string; verticals: VerticalKind[]; organizationType: OrganizationType; operatingMode: OperatingMode; verificationMode: VerificationMode; at: string; by: string },
  pack: CountryPolicyPack & { applicationExpiryDays?: number }, def: WorkflowDefinition = WORKFLOW_V1): OnboardingRecord {
  const req = requirementsFor(pack, i); const tasks: Record<string, TaskRecord> = {};
  for (const d of req.documents) tasks[d.key] = { key: d.key, kind: "DOCUMENT", mandatory: d.required, dependsOn: [], status: d.required ? "REQUIRED" : "NOT_REQUESTED", evidenceRefs: [], capabilities: capabilitiesFor(d.key, "DOCUMENT", i.verticals) };
  for (const c of req.credentials) tasks[c.key] = { key: c.key, kind: "CREDENTIAL", mandatory: c.required, dependsOn: (c.evidence ?? []).filter((k) => tasks[k]), status: c.required ? "REQUIRED" : "NOT_REQUESTED", evidenceRefs: [], capabilities: capabilitiesFor(c.key, "CREDENTIAL", i.verticals) };
  const expiresAt = new Date(Date.parse(i.at) + (pack.applicationExpiryDays ?? 60) * 86_400_000).toISOString();
  return { applicationId: i.applicationId, orgRef: i.orgRef, countryCode: i.countryCode.toUpperCase(), verticals: [...i.verticals], organizationType: i.organizationType, operatingMode: i.operatingMode,
    workflowVersion: def.version, policyVersion: pack.version, verificationMode: i.verificationMode, status: "DRAFT", tasks,
    facts: { agreementsSigned: false, subscriptionReady: false, payReady: false, workspaceProvisioned: false, marketplaceEligible: false }, riskSignals: [],
    restrictedCapabilities: [], pendingCompensations: [], createdAt: i.at, lastActivityAt: i.at, expiresAt, revision: 0, appliedKeys: [], history: [{ at: i.at, by: i.by, kind: "APPLICATION", to: "DRAFT", idempotencyKey: `create:${i.applicationId}` }] };
}

/** The application as the activation policy sees it. */
export const toDraft = (r: OnboardingRecord): ProviderApplicationDraft => ({
  applicationId: r.applicationId, countryCode: r.countryCode, verticals: r.verticals, organizationType: r.organizationType, operatingMode: r.operatingMode, status: r.status, verificationMode: r.verificationMode,
  tasks: Object.fromEntries(Object.values(r.tasks).map((t) => [t.key, t.status])), riskSignals: r.riskSignals, ...(r.ocrConfidenceMin !== undefined ? { ocrConfidenceMin: r.ocrConfidenceMin } : {}), ...(r.duplicateScore !== undefined ? { duplicateScore: r.duplicateScore } : {}),
  ...r.facts, policyVersion: r.policyVersion,
});

export type Command =
  | { type: "TRANSITION"; to: ApplicationStatus; reason?: string }
  | { type: "TASK"; taskKey: string; to: TaskStatus; verifier?: { kind: VerifierKind; ref: string }; evidenceRef?: string; expiresOn?: string; note?: string }
  | { type: "FACT"; facts: Partial<Facts>; source: "KIOREX" }
  | { type: "RISK"; riskSignals?: string[]; duplicateScore?: number; ocrConfidenceMin?: number; source: "KIOREX" }
  | { type: "EXPIRE_IF_STALE" }
  | { type: "CREDENTIAL_LAPSED"; taskKey: string; to: "EXPIRED" | "REVOKED" }
  | { type: "STEP_FAILED"; step: "PROVISIONING" | "CONFIGURATION"; compensations: string[]; reason: string }
  | { type: "COMPENSATED"; compensation: string };
export interface Envelope { idempotencyKey: string; at: string; by: string; command: Command }

/**
 * Apply one command (pure): returns the new record, or the same record when the idempotency key was already applied. Throws WorkflowError on any
 * illegal step; the record is never half-changed.
 */
export function apply(r0: OnboardingRecord, e: Envelope, pack: CountryPolicyPack, def: WorkflowDefinition = WORKFLOW_V1): OnboardingRecord {
  if (r0.appliedKeys.includes(e.idempotencyKey)) return r0;
  if (def.version !== r0.workflowVersion) fail("NO_MIGRATION_PATH", `record is on workflow v${r0.workflowVersion}, definition is v${def.version}: migrate first`);
  const r: OnboardingRecord = structuredClone(r0);
  const log = (h: Omit<HistoryEntry, "at" | "by" | "idempotencyKey">) => r.history.push({ ...h, at: e.at, by: e.by, idempotencyKey: e.idempotencyKey });
  const move = (to: ApplicationStatus, note?: string) => {
    if (r.status === to) return;
    if (!def.transitions[r.status]?.includes(to)) fail("ILLEGAL_TRANSITION", `${r.status} -> ${to}`, { from: r.status, to });
    if (to === "ACTIVATED") {
      const d = activationDecision(toDraft(r), assessRisk(toDraft(r), pack), pack);
      const needed = r.operatingMode === "KIORLY_STANDALONE" ? (["softwareSubscription", "regulatedClinical"] as const) : r.operatingMode === "KIOREX_MARKETPLACE" ? (["marketplaceParticipation", "regulatedClinical"] as const) : (["softwareSubscription", "marketplaceParticipation", "regulatedClinical"] as const);
      const closed = needed.filter((g) => !d.gates[g]);
      if (closed.length) fail("ACTIVATION_GATES_CLOSED", `gates closed: ${closed.join(", ")}`, { closed, reasons: Object.fromEntries(closed.map((g) => [g, d.reasons[g]])) });
    }
    if (r.status === "EXPIRED" && to === "AWAITING_SUBMISSION") r.expiresAt = new Date(Date.parse(e.at) + ((pack as { applicationExpiryDays?: number }).applicationExpiryDays ?? 60) * 86_400_000).toISOString(); // renewal
    log({ kind: "APPLICATION", from: r.status, to, ...(note ? { note } : {}) }); r.status = to;
  };
  const c = e.command;
  switch (c.type) {
    case "TRANSITION": move(c.to, c.reason); break;
    case "TASK": {
      const t = r.tasks[c.taskKey] ?? fail("UNKNOWN_TASK", c.taskKey);
      if (t.status === c.to && c.to !== "SUBMITTED") break;
      if (!TASK_NEXT[t.status].includes(c.to)) fail("ILLEGAL_TASK_TRANSITION", `${c.taskKey}: ${t.status} -> ${c.to}`);
      if (c.to === "PROCESSING" || c.to === "VERIFIED") { const open = t.dependsOn.filter((k) => r.tasks[k]?.status !== "VERIFIED"); if (open.length) fail("DEPENDENCIES_UNMET", `${c.taskKey} waits for ${open.join(", ")}`, { waitingFor: open }); }
      if (c.to === "VERIFIED") {
        if (c.verifier?.kind !== "PERSON") fail("NOT_HUMAN_VERIFIED", `${c.taskKey}: only a person verifies (got ${c.verifier?.kind ?? "none"}); OCR, AI, fixtures and registry answers are advice`);
        t.verifiedBy = { kind: "PERSON", ref: c.verifier!.ref, at: e.at };
      }
      if (c.evidenceRef) t.evidenceRefs = [...t.evidenceRefs, c.evidenceRef].slice(-20);
      if (c.expiresOn) t.expiresOn = c.expiresOn;
      log({ kind: "TASK", taskKey: c.taskKey, from: t.status, to: c.to, ...(c.note ? { note: c.note } : {}) }); t.status = c.to;
      if (c.to === "VERIFIED" && r.status === "RESTRICTED") { // a renewed credential lifts only its own restriction
        r.restrictedCapabilities = r.restrictedCapabilities.filter((cap) => !t.capabilities.includes(cap) || Object.values(r.tasks).some((o) => o.key !== t.key && o.mandatory && o.status !== "VERIFIED" && o.capabilities.includes(cap)));
      }
      break;
    }
    case "FACT": if (c.source !== "KIOREX") fail("ILLEGAL_TRANSITION", "facts come from Kiorex-held records only"); r.facts = { ...r.facts, ...c.facts }; log({ kind: "FACT", note: Object.keys(c.facts).join(",") }); break;
    case "RISK": if (c.source !== "KIOREX") fail("ILLEGAL_TRANSITION", "risk inputs come from Kiorex-held records only");
      if (c.riskSignals) r.riskSignals = [...c.riskSignals]; if (c.duplicateScore !== undefined) r.duplicateScore = c.duplicateScore; if (c.ocrConfidenceMin !== undefined) r.ocrConfidenceMin = c.ocrConfidenceMin; log({ kind: "FACT", note: "risk inputs" }); break;
    case "EXPIRE_IF_STALE": if (Date.parse(e.at) >= Date.parse(r.expiresAt) && def.transitions[r.status]?.includes("EXPIRED")) move("EXPIRED", "application deadline passed"); break;
    case "CREDENTIAL_LAPSED": {
      const t = r.tasks[c.taskKey] ?? fail("UNKNOWN_TASK", c.taskKey);
      if (t.status !== "VERIFIED") break;
      log({ kind: "TASK", taskKey: t.key, from: t.status, to: c.to }); t.status = c.to;
      if (t.mandatory && (r.status === "ACTIVATED" || r.status === "RESTRICTED")) {
        r.restrictedCapabilities = [...new Set([...r.restrictedCapabilities, ...t.capabilities])].sort();
        if (r.status === "ACTIVATED") move("RESTRICTED", `credential ${t.key} ${c.to.toLowerCase()}: restricted ${t.capabilities.join(", ") || "nothing"}`);
      }
      break;
    }
    case "STEP_FAILED": { // compensation: the product runs these and acknowledges each one; the application waits in manual review
      r.pendingCompensations = [...new Set([...r.pendingCompensations, ...c.compensations])];
      log({ kind: "COMPENSATION", note: `${c.step} failed: ${c.reason}; compensate ${c.compensations.join(", ")}` });
      if (r.status === "PROVISIONING" || r.status === "CONFIGURATION_IN_PROGRESS") move("AWAITING_MANUAL_REVIEW", `${c.step} failed`);
      break;
    }
    case "COMPENSATED": r.pendingCompensations = r.pendingCompensations.filter((x) => x !== c.compensation); log({ kind: "COMPENSATION", note: `done: ${c.compensation}` }); break;
  }
  if (r.status === "PROVISIONING" && r.pendingCompensations.length) fail("ILLEGAL_TRANSITION", "provisioning cannot restart while compensations are pending", { pending: r.pendingCompensations });
  r.lastActivityAt = e.at; r.revision += 1; r.appliedKeys = [...r.appliedKeys, e.idempotencyKey].slice(-200);
  return r;
}

/** Migrate a record to a newer workflow version: statuses through the definition's map, tasks re-seeded from the policy (new ones REQUIRED, dropped ones SUPERSEDED). */
export function migrate(r0: OnboardingRecord, to: WorkflowDefinition, pack: CountryPolicyPack, e: { at: string; by: string; idempotencyKey: string }): OnboardingRecord {
  if (r0.workflowVersion === to.version) return r0;
  if (!to.migratesFrom || to.migratesFrom.version !== r0.workflowVersion) fail("NO_MIGRATION_PATH", `v${r0.workflowVersion} -> v${to.version}`);
  const r = structuredClone(r0); const mapped = to.migratesFrom!.statusMap[r.status] ?? (to.transitions[r.status] !== undefined ? r.status : undefined);
  if (!mapped) fail("UNMAPPED_STATUS", `status ${r.status} has no place in v${to.version}`);
  const fresh = createRecord({ applicationId: r.applicationId, orgRef: r.orgRef, countryCode: r.countryCode, verticals: r.verticals, organizationType: r.organizationType, operatingMode: r.operatingMode, verificationMode: r.verificationMode, at: e.at, by: e.by }, pack, to);
  for (const k of Object.keys(fresh.tasks)) if (!r.tasks[k]) r.tasks[k] = fresh.tasks[k]!;
  for (const k of Object.keys(r.tasks)) if (!fresh.tasks[k] && r.tasks[k]!.status !== "SUPERSEDED") { r.history.push({ at: e.at, by: e.by, kind: "TASK", taskKey: k, from: r.tasks[k]!.status, to: "SUPERSEDED", note: "dropped by the policy", idempotencyKey: e.idempotencyKey }); r.tasks[k]!.status = "SUPERSEDED"; r.tasks[k]!.mandatory = false; }
  r.history.push({ at: e.at, by: e.by, kind: "MIGRATION", from: `v${r.workflowVersion}:${r.status}`, to: `v${to.version}:${mapped}`, idempotencyKey: e.idempotencyKey });
  r.workflowVersion = to.version; r.status = mapped!; r.policyVersion = pack.version; r.revision += 1; r.appliedKeys = [...r.appliedKeys, e.idempotencyKey].slice(-200);
  return r;
}

// ───────────────────────────── store port and runner ─────────────────────────────
export interface OnboardingStore {
  load(applicationId: string): Promise<OnboardingRecord | null>;
  /** Save only if the stored revision equals `expectedRevision` (insert when -1). Returns false on conflict. */
  save(record: OnboardingRecord, expectedRevision: number): Promise<boolean>;
}
export class MemoryOnboardingStore implements OnboardingStore {
  readonly rows = new Map<string, OnboardingRecord>();
  async load(id: string) { const r = this.rows.get(id); return r ? structuredClone(r) : null; }
  async save(r: OnboardingRecord, expected: number) { const cur = this.rows.get(r.applicationId); if ((cur?.revision ?? -1) !== expected) return false; this.rows.set(r.applicationId, structuredClone(r)); return true; }
}
/** Load, apply, save with optimistic concurrency; a conflict reloads and re-applies (the command is idempotent), up to `retries` times. */
export class OnboardingWorkflow {
  private readonly store: OnboardingStore; private readonly packOf: (r: OnboardingRecord) => CountryPolicyPack; private readonly def: WorkflowDefinition;
  constructor(store: OnboardingStore, packOf: (r: OnboardingRecord) => CountryPolicyPack, def: WorkflowDefinition = WORKFLOW_V1) { this.store = store; this.packOf = packOf; this.def = def; }
  async create(r: OnboardingRecord): Promise<OnboardingRecord> { if (!(await this.store.save(r, -1))) { const ex = await this.store.load(r.applicationId); if (ex) return ex; fail("REVISION_CONFLICT", "create raced"); } return r; }
  async dispatch(applicationId: string, e: Envelope, retries = 3): Promise<OnboardingRecord> {
    for (let i = 0; ; i++) {
      const cur = (await this.store.load(applicationId)) ?? fail("NOT_FOUND", applicationId);
      const next = apply(cur, e, this.packOf(cur), this.def);
      if (next === cur) return cur;
      if (await this.store.save(next, cur.revision)) return next;
      if (i >= retries) fail("REVISION_CONFLICT", `${applicationId}: concurrent updates, gave up after ${retries + 1} tries`);
    }
  }
}
