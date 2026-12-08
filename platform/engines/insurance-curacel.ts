// Curacel Health adapter (E34 programme 2026-12-08).
// Source of truth for paths/servers: public OpenAPI at https://docs.curacel.co/openapi.json
// (summary fixture: fixtures/curacel-health-openapi-summary.json).
// Authenticated sandbox/production calls are EXTERNALLY_BLOCKED until credentials are provided
// via secret refs and founder authorization. Fixture transport is the only automated path.
import {
  assertCapability,
  builtInManualAdapter,
  builtInMockAdapter,
  normalizePartnerHttpError,
  type AdapterDescriptor,
  type CapabilityMap,
  type InsuranceCapability,
  InsuranceAdapterError,
} from "./insurance-adapter-sdk.ts";

export const CURACEL_OPENAPI_VERSION = "1.0.0";
export const CURACEL_ADAPTER_ID = "insurance.curacel_health";

/** Documented environments (Curacel Environment guide + OpenAPI servers). Staging noted in docs but not in OpenAPI servers list. */
export const CURACEL_ENVIRONMENTS = {
  production: "https://api.health.curacel.co/api",
  sandbox: "https://api.sandbox.claims.curacel.co/api",
  staging: "https://api.avengers.claims.curacel.co/api",
} as const;

export type CuracelEnv = keyof typeof CURACEL_ENVIRONMENTS;

/** Capability mapping derived from public OpenAPI paths — not from commercial Egypt coverage claims. */
export const CURACEL_CAPABILITY_MAP: CapabilityMap = {
  getCapabilities: "SUPPORTED",
  healthCheck: "SUPPORTED",
  verifyMembership: "PARTNER_API", // GET /v1/enrollees/single-enrollee
  checkEligibility: "PARTNER_API", // enrollee + benefits endpoints (not a dedicated eligibility resource)
  checkCoverage: "PARTNER_API", // GET /v1/enrollees/single-enrollee/benefits
  getBenefitLimits: "PARTNER_API",
  getProviderNetwork: "UNSUPPORTED",
  getContractedTariffs: "UNSUPPORTED",
  requestPreAuthorization: "PARTNER_API", // POST /v1/pa-requests
  getAuthorizationStatus: "PARTNER_API", // GET /v1/pa-requests/{id}
  updateAuthorization: "UNSUPPORTED",
  cancelAuthorization: "UNSUPPORTED",
  submitClaim: "PARTNER_API", // POST /v1/claims
  getClaimStatus: "PARTNER_API", // GET /v1/claims/{id}
  correctClaim: "EXTERNALLY_BLOCKED",
  cancelClaim: "EXTERNALLY_BLOCKED",
  submitAppeal: "UNSUPPORTED",
  fetchRemittances: "FILE_BASED", // piles mark-as-paid exists; remittance list not clearly documented as ER
  getSettlementStatus: "PARTNER_API", // POST /v1/piles/{pileId}/mark-as-paid is write; status via claims
  getDrugFormulary: "UNSUPPORTED",
  checkPrescriptionCoverage: "UNSUPPORTED",
  processWebhook: "EXTERNALLY_BLOCKED", // no public webhook schema confirmed in OpenAPI summary
};

export function curacelDescriptor(opts: { markets?: string[]; lifecycle?: AdapterDescriptor["lifecycle"]; credentialRefs?: string[] } = {}): AdapterDescriptor {
  const hasCreds = (opts.credentialRefs?.length ?? 0) > 0;
  return {
    adapterId: CURACEL_ADAPTER_ID,
    partnerRef: "curacel",
    label: "Curacel Health",
    protocols: ["REST"],
    lifecycle: opts.lifecycle ?? (hasCreds ? "SANDBOX_CONFIGURED" : "PUBLIC_DOCUMENTATION_AVAILABLE"),
    operatingMode: hasCreds ? "SANDBOX_INTEGRATED" : "MANUAL",
    capabilities: { ...CURACEL_CAPABILITY_MAP },
    credentialRefs: opts.credentialRefs,
    markets: opts.markets ?? ["EG", "NG", "GH", "KE"],
    notes: "Public OpenAPI available. Egyptian insurer coverage through Curacel is COMMERCIALLY UNVERIFIED. Do not claim Egypt market coverage from API existence alone.",
  };
}

export type CuracelHttp = (req: { method: string; path: string; body?: unknown; headers?: Record<string, string> }) => Promise<{ status: number; json?: any; body?: string }>;

export interface CuracelClientConfig {
  env: CuracelEnv;
  /** Bearer token or API key — only from secret resolution outside this module. Empty = fixture-only / blocked. */
  bearerToken?: string;
  http: CuracelHttp;
  /** When true, never call partner; use deterministic fixture responses. */
  fixtureOnly?: boolean;
}

export interface CuracelEnrolleeQuery { insuranceNumber: string; hmoId?: number }
export interface CuracelClaimCreate {
  /** Opaque business key for idempotency at the product layer. */
  idempotencyKey: string;
  encounterDate: string;
  insuranceNumber: string;
  items: Array<{ name: string; amount: number; qty?: number }>;
  diagnoses?: Array<{ code: string; name?: string }>;
  floatingEnrollee?: boolean;
}

export interface CuracelNormalizedClaim {
  externalId: string;
  status: "QUEUED" | "APPROVED" | "PARTIAL" | "DENIED" | "UNKNOWN";
  approvedAmount?: number;
  rawStatus?: string;
}

function requireAuth(cfg: CuracelClientConfig): string {
  if (cfg.fixtureOnly) return "fixture";
  if (!cfg.bearerToken) throw new InsuranceAdapterError("CREDENTIALS_MISSING", "Curacel bearer token / API key not configured (secret ref required)", { retryable: false });
  return cfg.bearerToken;
}

function mapClaimStatus(raw: unknown): CuracelNormalizedClaim["status"] {
  const s = String(raw ?? "").toLowerCase();
  if (s.includes("partial")) return "PARTIAL";
  if (s.includes("approv") || s === "complete" || s === "vetted") return "APPROVED";
  if (s.includes("deny") || s.includes("reject")) return "DENIED";
  if (s.includes("queue") || s.includes("submit") || s.includes("draft") || s.includes("pend")) return "QUEUED";
  return "UNKNOWN";
}

/** Deterministic fixture server for conformance tests (no network). */
export function curacelFixtureHttp(): CuracelHttp {
  return async (req) => {
    if (req.path === "/v1/auth/login" && req.method === "POST") {
      return { status: 200, json: { token: "fx_curacel_token" } };
    }
    if (req.path === "/v1/hmos" && req.method === "GET") {
      return { status: 200, json: { data: [{ id: 1, name: "Fixture HMO" }] } };
    }
    if (req.path.startsWith("/v1/enrollees/single-enrollee") && req.method === "GET") {
      const q = req.path.includes("insurance_number=");
      const num = (req.path.match(/insurance_number=([^&]+)/) ?? [])[1] ?? "";
      if (decodeURIComponent(num).endsWith("0")) return { status: 404, json: { message: "enrollee not found", code: "404" } };
      if (req.path.includes("/benefits")) {
        return { status: 200, json: { data: [{ name: "Outpatient", limit: 100000, used: 1000 }] } };
      }
      return { status: 200, json: { data: { id: 42, insurance_number: decodeURIComponent(num), first_name: "Fixture", last_name: "Member", status: "active" } } };
    }
    if (req.path === "/v1/claims" && req.method === "POST") {
      const body = (req.body ?? {}) as CuracelClaimCreate & { insurance_number?: string; _idempotency_key?: string; items?: Array<{ amount: number; qty?: number }> };
      const items = body.items ?? [];
      const total = items.reduce((s, i) => s + Number(i.amount) * (i.qty ?? 1), 0);
      const insuranceNumber = body.insuranceNumber ?? body.insurance_number ?? "";
      const idem = String(body.idempotencyKey ?? body._idempotency_key ?? "noidem");
      if (insuranceNumber.endsWith("0")) return { status: 422, json: { message: "invalid membership", code: "422" } };
      if (total > 10_000_000) {
        return { status: 200, json: { data: { id: `fx_${idem.slice(0, 8)}`, status: "partially_approved", approved_amount: total / 2 } } };
      }
      return { status: 200, json: { data: { id: `fx_${idem.slice(0, 8)}`, status: "submitted", approved_amount: null } } };
    }
    if (req.path.startsWith("/v1/claims/") && req.method === "GET") {
      const id = req.path.slice("/v1/claims/".length);
      if (id.endsWith("_d")) return { status: 200, json: { data: { id, status: "rejected", approved_amount: 0 } } };
      return { status: 200, json: { data: { id, status: "approved", approved_amount: 1000 } } };
    }
    if (req.path === "/v1/pa-requests" && req.method === "POST") {
      return { status: 200, json: { data: { id: 7, status: "pending", pa_code: "PA-FX-7" } } };
    }
    if (req.path.startsWith("/v1/pa-requests/") && req.method === "GET") {
      return { status: 200, json: { data: { id: Number(req.path.split("/").pop()), status: "approved", pa_code: "PA-FX-7" } } };
    }
    if (req.path === "/v1/claims" && req.method === "GET") {
      return { status: 200, json: { data: [], meta: { current_page: 1 } } };
    }
    return { status: 404, json: { message: "fixture path not found", code: "404" } };
  };
}

export class CuracelHealthClient {
  readonly descriptor: AdapterDescriptor;
  private readonly cfg: CuracelClientConfig;
  constructor(cfg: CuracelClientConfig, descriptor?: AdapterDescriptor) {
    this.cfg = cfg;
    this.descriptor = descriptor ?? curacelDescriptor({
      credentialRefs: cfg.bearerToken && !cfg.fixtureOnly ? ["secret:curacel/bearer"] : undefined,
      lifecycle: cfg.fixtureOnly ? "PUBLIC_DOCUMENTATION_AVAILABLE" : undefined,
    });
  }

  private async call(op: InsuranceCapability, method: string, path: string, body?: unknown): Promise<any> {
    assertCapability(this.descriptor, op);
    const token = requireAuth(this.cfg);
    if (!this.cfg.fixtureOnly && this.cfg.env === "production" && this.descriptor.lifecycle !== "PRODUCTION_APPROVED" && this.descriptor.lifecycle !== "LIVE") {
      throw new InsuranceAdapterError("EXTERNAL_BLOCKED", "Curacel production calls require PRODUCTION_APPROVED lifecycle", { retryable: false });
    }
    const base = CURACEL_ENVIRONMENTS[this.cfg.env];
    const r = await this.cfg.http({
      method,
      path,
      body,
      headers: {
        accept: "application/json",
        authorization: `Bearer ${token}`,
        ...(body ? { "content-type": "application/json" } : {}),
        "x-curacel-base": base,
      },
    });
    if (r.status >= 400) throw normalizePartnerHttpError(r.status, r.json);
    return r.json;
  }

  async healthCheck(): Promise<{ ok: boolean; env: CuracelEnv; fixtureOnly: boolean }> {
    assertCapability(this.descriptor, "healthCheck");
    if (this.cfg.fixtureOnly) return { ok: true, env: this.cfg.env, fixtureOnly: true };
    if (!this.cfg.bearerToken) return { ok: false, env: this.cfg.env, fixtureOnly: false };
    try {
      await this.call("healthCheck", "GET", "/v1/hmos");
      return { ok: true, env: this.cfg.env, fixtureOnly: false };
    } catch {
      return { ok: false, env: this.cfg.env, fixtureOnly: false };
    }
  }

  async listInsurers(): Promise<Array<{ id: number; name: string }>> {
    const j = await this.call("getCapabilities", "GET", "/v1/hmos");
    const rows = j?.data ?? j ?? [];
    return (Array.isArray(rows) ? rows : []).map((x: any) => ({ id: Number(x.id), name: String(x.name ?? "") }));
  }

  async verifyMembership(q: CuracelEnrolleeQuery): Promise<{ found: boolean; enrolleeId?: number; status?: string; provenance: "SIMULATED" | "SANDBOX" | "LIVE" }> {
    const path = `/v1/enrollees/single-enrollee?insurance_number=${encodeURIComponent(q.insuranceNumber)}${q.hmoId != null ? `&hmo_id=${q.hmoId}` : ""}`;
    try {
      const j = await this.call("verifyMembership", "GET", path);
      const d = j?.data ?? j;
      return {
        found: true,
        enrolleeId: d?.id != null ? Number(d.id) : undefined,
        status: d?.status != null ? String(d.status) : undefined,
        provenance: this.cfg.fixtureOnly ? "SIMULATED" : this.cfg.env === "production" ? "LIVE" : "SANDBOX",
      };
    } catch (e) {
      if (e instanceof InsuranceAdapterError && e.code === "INVALID_MEMBERSHIP") {
        return { found: false, provenance: this.cfg.fixtureOnly ? "SIMULATED" : this.cfg.env === "production" ? "LIVE" : "SANDBOX" };
      }
      throw e;
    }
  }

  async getBenefits(q: CuracelEnrolleeQuery): Promise<{ items: Array<{ name: string; limit?: number; used?: number }>; provenance: "SIMULATED" | "SANDBOX" | "LIVE" }> {
    const path = `/v1/enrollees/single-enrollee/benefits?insurance_number=${encodeURIComponent(q.insuranceNumber)}`;
    const j = await this.call("checkCoverage", "GET", path);
    const rows = j?.data ?? [];
    return {
      items: (Array.isArray(rows) ? rows : []).map((x: any) => ({ name: String(x.name ?? ""), limit: x.limit != null ? Number(x.limit) : undefined, used: x.used != null ? Number(x.used) : undefined })),
      provenance: this.cfg.fixtureOnly ? "SIMULATED" : this.cfg.env === "production" ? "LIVE" : "SANDBOX",
    };
  }

  async submitClaim(c: CuracelClaimCreate): Promise<CuracelNormalizedClaim & { provenance: "SIMULATED" | "SANDBOX" | "LIVE" }> {
    if (!c.items?.length) throw new InsuranceAdapterError("INVALID_CLAIM", "claim requires at least one item");
    const j = await this.call("submitClaim", "POST", "/v1/claims", {
      insurance_number: c.insuranceNumber,
      encounter_date: c.encounterDate,
      floating_enrollee: c.floatingEnrollee ?? false,
      items: c.items,
      diagnoses: c.diagnoses,
      // Partner-specific fields stay inside the adapter.
      _idempotency_key: c.idempotencyKey,
    });
    const d = j?.data ?? j;
    return {
      externalId: String(d?.id ?? ""),
      status: mapClaimStatus(d?.status),
      approvedAmount: d?.approved_amount != null ? Number(d.approved_amount) : undefined,
      rawStatus: d?.status != null ? String(d.status) : undefined,
      provenance: this.cfg.fixtureOnly ? "SIMULATED" : this.cfg.env === "production" ? "LIVE" : "SANDBOX",
    };
  }

  async getClaim(id: string): Promise<CuracelNormalizedClaim & { provenance: "SIMULATED" | "SANDBOX" | "LIVE" }> {
    const j = await this.call("getClaimStatus", "GET", `/v1/claims/${encodeURIComponent(id)}`);
    const d = j?.data ?? j;
    return {
      externalId: String(d?.id ?? id),
      status: mapClaimStatus(d?.status),
      approvedAmount: d?.approved_amount != null ? Number(d.approved_amount) : undefined,
      rawStatus: d?.status != null ? String(d.status) : undefined,
      provenance: this.cfg.fixtureOnly ? "SIMULATED" : this.cfg.env === "production" ? "LIVE" : "SANDBOX",
    };
  }

  async requestPreAuthorization(body: Record<string, unknown>): Promise<{ externalId: string; status: string; paCode?: string; provenance: "SIMULATED" | "SANDBOX" | "LIVE" }> {
    const j = await this.call("requestPreAuthorization", "POST", "/v1/pa-requests", body);
    const d = j?.data ?? j;
    return {
      externalId: String(d?.id ?? ""),
      status: String(d?.status ?? "UNKNOWN"),
      paCode: d?.pa_code != null ? String(d.pa_code) : undefined,
      provenance: this.cfg.fixtureOnly ? "SIMULATED" : this.cfg.env === "production" ? "LIVE" : "SANDBOX",
    };
  }
}

/** Default registry entry set for Egypt discovery — Curacel + manual/mock. */
export function egyptDiscoveryAdapters(): AdapterDescriptor[] {
  return [builtInManualAdapter(["EG"]), builtInMockAdapter(["EG"]), curacelDescriptor({ markets: ["EG"] })];
}
