import { ProviderCallError } from "./provider-types.ts";

/** HTTP transport is INJECTED into every adapter: production uses fetchTransport, tests use FixtureTransport (recorded exchanges). */
export interface HttpRequest { method: 'GET' | 'POST' | 'PUT' | 'DELETE'; url: string; headers: Record<string, string>; body?: string; /** binary body (DICOM); `body` then holds its latin1 view for logging-free inspection in tests */ bodyBytes?: Buffer; timeoutMs: number }
export interface HttpResponse { status: number; headers: Record<string, string>; body: string }
export type HttpTransport = (r: HttpRequest) => Promise<HttpResponse>;
/** Byte-stream transport for protocols that are not HTTP (clamd INSTREAM, HL7 MLLP, ASTM): write `payload`, read until `isComplete(buffer)` or the peer closes. */
export interface StreamRequest { host: string; port: number; payload: Buffer; timeoutMs: number; isComplete?: (b: Buffer) => boolean }
export type StreamTransport = (r: StreamRequest) => Promise<Buffer>;

// fetchTransport (outbound fetch with the host's SSRF guard) and tcpTransport (node:net) are I/O and live in the host application; they implement HttpTransport / StreamTransport.

export type StatusCode = 'TIMEOUT' | 'NETWORK' | 'RATE_LIMITED' | 'UNAUTHORIZED' | 'REJECTED' | 'INVALID_REQUEST' | 'PROVIDER_UNAVAILABLE' | 'BAD_RESPONSE';
export function mapStatus(status: number): { code: StatusCode; retryable: boolean } {
  if (status === 429) return { code: 'RATE_LIMITED', retryable: true };
  if (status === 401 || status === 403) return { code: 'UNAUTHORIZED', retryable: false };
  if (status === 408) return { code: 'TIMEOUT', retryable: true };
  if (status >= 500) return { code: 'PROVIDER_UNAVAILABLE', retryable: true };
  if (status === 422 || status === 400) return { code: 'INVALID_REQUEST', retryable: false };
  return { code: 'REJECTED', retryable: false };
}
/** Short vendor error code from a JSON error body (Meta `error.code`, generic `code` / `errors[0].code`). Only a bounded token is kept, never text. */
export function vendorCodeOf(text: string): string | undefined {
  try {
    const j = JSON.parse(text); const c = j?.error?.code ?? j?.errors?.[0]?.code ?? j?.code;
    return (typeof c === 'number' || typeof c === 'string') && /^[A-Za-z0-9_.-]{1,40}$/.test(String(c)) ? String(c) : undefined;
  } catch { return undefined; }
}

export interface VendorHttpOptions { transport: HttpTransport; baseUrl: string; timeoutMs?: number; headers?: () => Record<string, string> | Promise<Record<string, string>> }
export interface VendorCall { method?: HttpRequest['method']; path: string; json?: unknown; form?: Record<string, string>; rawBody?: string; rawBytes?: Buffer; contentType?: string; headers?: Record<string, string>; idempotencyKey?: string; query?: Record<string, string> }
export interface VendorJson { status: number; json: any; headers: Record<string, string>; vendorCode?: string }

/** One attempt of a vendor call: builds the request, maps HTTP failures to ProviderCallError (retryable or not), parses JSON. Retries, breaker and audit live in runtime.ts, not here. */
export function vendorHttp(o: VendorHttpOptions) {
  return async (c: VendorCall): Promise<VendorJson> => {
    const q = c.query ? `?${new URLSearchParams(c.query).toString()}` : '';
    const body = c.rawBytes ? c.rawBytes.toString('latin1') : c.form ? new URLSearchParams(c.form).toString() : c.rawBody ?? (c.json === undefined ? undefined : JSON.stringify(c.json));
    const ct = c.form ? 'application/x-www-form-urlencoded' : c.contentType ?? (c.json !== undefined ? 'application/json' : undefined);
    const headers: Record<string, string> = { accept: 'application/json', ...(ct ? { 'content-type': ct } : {}), ...(await o.headers?.()), ...c.headers };
    if (c.idempotencyKey) headers['idempotency-key'] = c.idempotencyKey;
    const res = await o.transport({ method: c.method ?? (body === undefined ? 'GET' : 'POST'), url: `${o.baseUrl.replace(/\/+$/, '')}${c.path.startsWith('/') ? '' : '/'}${c.path}${q}`, headers, body, ...(c.rawBytes ? { bodyBytes: c.rawBytes } : {}), timeoutMs: o.timeoutMs ?? 8000 });
    const lower: Record<string, string> = Object.fromEntries(Object.entries(res.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
    if (res.status >= 200 && res.status < 300) {
      let json: any = {};
      if (res.body) { try { json = JSON.parse(res.body); } catch { throw new ProviderCallError('BAD_RESPONSE', false, res.status); } }
      return { status: res.status, json, headers: lower };
    }
    const m = mapStatus(res.status);
    throw new ProviderCallError(m.code, m.retryable, res.status, 1, vendorCodeOf(res.body));
  };
}

/** Adapter for legacy vendor senders that take a fetch-like function: routes them through the injected transport. */
export const transportAsFetch = (t: HttpTransport) => async (url: string, init: RequestInit = {}): Promise<Response> => {
  const headers: Record<string, string> = {}; new Headers(init.headers).forEach((v, k) => { headers[k] = v; });
  const r = await t({ method: (init.method ?? 'GET') as HttpRequest['method'], url, headers, body: typeof init.body === 'string' ? init.body : init.body ? String(init.body) : undefined, timeoutMs: 8000 });
  return new Response(r.body, { status: r.status, headers: r.headers });
};
