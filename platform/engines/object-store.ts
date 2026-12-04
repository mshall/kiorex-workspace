// S26 clinical photo and file store outside the database: an object-store port, an upload policy (size limits per category, content sniffed from the bytes,
// SHA-256, fail-closed malware scan) and keys that carry no patient data. Adapters: an in-memory fixture and an S3-compatible REST adapter signed with SigV4
// over the injected transport (no @aws-sdk anywhere; the same adapter speaks to any S3-compatible store, e.g. Huawei OBS in S3 mode). FIXTURE_TESTED only:
// no bucket exists yet (founder/infra approval for kx-test). Products keep only the object key and metadata in their database.
import { createHash, randomUUID } from "node:crypto";
import { adapterMeta, type AdapterDef, type FamilyDef } from "./provider-family.ts";
import { isSafeToStore, type MalwarePort } from "./provider-malware.ts";
import { presignV4, signV4 } from "./provider-sigv4.ts";
import { ProviderCallError, type Idem, type ProviderPort } from "./provider-types.ts";

export interface PutInput extends Idem { key: string; bytes: Buffer; contentType: string; sha256: string }
export interface ObjectHead { key: string; sizeBytes: number; contentType: string; etag?: string }
export interface ObjectStorePort extends ProviderPort {
  put(i: PutInput): Promise<{ etag?: string }>;
  get(i: { key: string }): Promise<{ bytes: Buffer; contentType: string } | null>;
  head(i: { key: string }): Promise<ObjectHead | null>;
  delete(i: Idem & { key: string }): Promise<{ deleted: boolean }>;
  /** Time-limited download URL (at most 15 minutes). */
  signedUrl(i: { key: string; expiresSeconds: number }): Promise<string>;
}

// ───────────────────────────── upload policy ─────────────────────────────
export type FileCategory = "CLINICAL_PHOTO" | "CLINICAL_VIDEO" | "DOCUMENT" | "DICOM" | "AUDIO";
export interface CategoryPolicy { maxBytes: number; types: string[] }
export const DEFAULT_POLICY: Readonly<Record<FileCategory, CategoryPolicy>> = Object.freeze({
  CLINICAL_PHOTO: { maxBytes: 25 * 1024 * 1024, types: ["image/jpeg", "image/png", "image/webp", "image/heic"] },
  CLINICAL_VIDEO: { maxBytes: 200 * 1024 * 1024, types: ["video/mp4", "video/quicktime", "video/webm"] },
  DOCUMENT: { maxBytes: 20 * 1024 * 1024, types: ["application/pdf", "image/jpeg", "image/png"] },
  DICOM: { maxBytes: 500 * 1024 * 1024, types: ["application/dicom"] },
  AUDIO: { maxBytes: 50 * 1024 * 1024, types: ["audio/webm", "audio/ogg", "audio/wav", "audio/mp4"] },
});
/** Content type from the first bytes (never trusted from the client's header or the file name). Null when unrecognised. */
export function sniffType(b: Buffer): string | null {
  const at = (o: number, s: string) => b.length >= o + s.length && b.toString("latin1", o, o + s.length) === s;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (at(0, "\x89PNG\r\n\x1a\n")) return "image/png";
  if (at(0, "RIFF") && at(8, "WEBP")) return "image/webp";
  if (at(0, "RIFF") && at(8, "WAVE")) return "audio/wav";
  if (at(0, "%PDF-")) return "application/pdf";
  if (at(128, "DICM")) return "application/dicom";
  if (at(0, "OggS")) return "audio/ogg";
  if (b.length >= 4 && b.readUInt32BE(0) === 0x1a45dfa3) return "video/webm"; // EBML (WebM); audio-only WebM is declared by the client and accepted for AUDIO
  if (at(4, "ftyp")) { const brand = b.toString("latin1", 8, 12); if (/^(heic|heix|mif1|msf1)$/.test(brand)) return "image/heic"; if (brand === "qt  ") return "video/quicktime"; if (/^M4A /.test(brand)) return "audio/mp4"; return "video/mp4"; }
  return null;
}
const sameFamily = (sniffed: string, declared: string) => sniffed === declared || (sniffed === "video/webm" && declared === "audio/webm") || (sniffed === "video/mp4" && declared === "audio/mp4");

/** Object key: organisation / category / year / month / random id. No patient name, number or file name ever appears in a key. */
export function objectKey(orgRef: string, category: FileCategory, at: string, id: string = randomUUID()): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(orgRef)) throw new Error("orgRef must be an opaque id");
  const d = new Date(at); if (!Number.isFinite(d.getTime())) throw new Error("not an instant");
  return `${orgRef}/${category.toLowerCase()}/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${id}`;
}
export const keyBelongsTo = (key: string, orgRef: string) => key.startsWith(`${orgRef}/`) && !key.includes("..");

export type StoredState = "AVAILABLE" | "QUARANTINED" | "REJECTED";
export interface StoredFile { key: string; orgRef: string; category: FileCategory; contentType: string; sizeBytes: number; sha256: string; state: StoredState; reason?: string; scannedVerdict?: string }

/**
 * Accept an upload: size and type checked against the category, type sniffed from the bytes, hash computed here, then a malware scan that fails CLOSED
 * (only CLEAN is stored as AVAILABLE; INFECTED, UNKNOWN and ERROR are QUARANTINED and the bytes are never written to the public prefix).
 */
export async function acceptUpload(u: { orgRef: string; category: FileCategory; declaredType: string; bytes: Buffer; at: string; idempotencyKey: string; id?: string }, ports: { store: ObjectStorePort; scanner: MalwarePort }, policy: Readonly<Record<FileCategory, CategoryPolicy>> = DEFAULT_POLICY): Promise<StoredFile> {
  const p = policy[u.category]; const key = objectKey(u.orgRef, u.category, u.at, u.id);
  const base = { key, orgRef: u.orgRef, category: u.category, contentType: u.declaredType, sizeBytes: u.bytes.length, sha256: createHash("sha256").update(u.bytes).digest("hex") };
  if (!u.bytes.length) return { ...base, state: "REJECTED", reason: "empty file" };
  if (u.bytes.length > p.maxBytes) return { ...base, state: "REJECTED", reason: `larger than ${p.maxBytes} bytes` };
  if (!p.types.includes(u.declaredType)) return { ...base, state: "REJECTED", reason: `${u.declaredType} not allowed for ${u.category}` };
  const sniffed = sniffType(u.bytes); if (!sniffed || !sameFamily(sniffed, u.declaredType)) return { ...base, state: "REJECTED", reason: `content is ${sniffed ?? "unrecognised"}, declared ${u.declaredType}` };
  let verdict: string;
  try { const r = await ports.scanner.scan({ filename: key, sizeBytes: u.bytes.length, sha256: base.sha256, bytes: u.bytes }); verdict = r.verdict; if (!isSafeToStore(r)) return { ...base, state: "QUARANTINED", reason: `scan ${r.verdict}`, scannedVerdict: r.verdict }; }
  catch { return { ...base, state: "QUARANTINED", reason: "scan ERROR", scannedVerdict: "ERROR" }; }
  await ports.store.put({ key, bytes: u.bytes, contentType: u.declaredType, sha256: base.sha256, idempotencyKey: u.idempotencyKey });
  return { ...base, state: "AVAILABLE", scannedVerdict: verdict };
}
/** Read for an organisation: refuses another organisation's key and verifies the stored bytes still match the recorded hash. */
export async function readFor(store: ObjectStorePort, orgRef: string, f: StoredFile): Promise<Buffer> {
  if (f.orgRef !== orgRef || !keyBelongsTo(f.key, orgRef)) throw new ProviderCallError("UNAUTHORIZED");
  if (f.state !== "AVAILABLE") throw new ProviderCallError("REJECTED");
  const o = await store.get({ key: f.key }); if (!o) throw new ProviderCallError("REJECTED");
  if (createHash("sha256").update(o.bytes).digest("hex") !== f.sha256) throw new ProviderCallError("BAD_RESPONSE");
  return o.bytes;
}
export const MAX_URL_SECONDS = 900;

// ───────────────────────────── adapters ─────────────────────────────
const fixture: AdapterDef<ObjectStorePort> = {
  meta: adapterMeta("object_store", "fixture", "In-memory object store", "fixture", "Map keyed by object key; signed URLs are fixture://<key>?exp=<epoch>; PUT is idempotent by key + sha256"),
  build: (c) => { const m = new Map<string, { bytes: Buffer; contentType: string; sha256: string }>(); return {
    async put(i) { if (createHash("sha256").update(i.bytes).digest("hex") !== i.sha256) throw new ProviderCallError("INVALID_REQUEST"); m.set(i.key, { bytes: Buffer.from(i.bytes), contentType: i.contentType, sha256: i.sha256 }); return { etag: i.sha256.slice(0, 32) }; },
    async get(i) { const o = m.get(i.key); return o ? { bytes: Buffer.from(o.bytes), contentType: o.contentType } : null; },
    async head(i) { const o = m.get(i.key); return o ? { key: i.key, sizeBytes: o.bytes.length, contentType: o.contentType, etag: o.sha256.slice(0, 32) } : null; },
    async delete(i) { return { deleted: m.delete(i.key) }; },
    async signedUrl(i) { if (i.expiresSeconds < 1 || i.expiresSeconds > MAX_URL_SECONDS) throw new ProviderCallError("INVALID_REQUEST"); return `fixture://${i.key}?exp=${Math.floor(c.now() / 1000) + i.expiresSeconds}`; },
    health: async () => ({ ok: true }),
  }; },
};

/** S3-compatible REST (path-style: {endpoint}/{bucket}/{key}). PUT with x-amz-content-sha256 = the file's hash, so the store rejects corrupted uploads. */
const s3: AdapterDef<ObjectStorePort> = {
  meta: adapterMeta("object_store", "s3_compatible", "S3-compatible object store (SigV4 REST)", "vendor", "PUT/GET/HEAD/DELETE /{bucket}/{key} with AWS Signature V4 (x-amz-content-sha256 signed), presigned GET by query-string SigV4 (UNSIGNED-PAYLOAD); signer checked against AWS's published S3 examples"),
  build: (c) => {
    const v = c.values; const region = v.region; const bucket = v.bucket; const endpoint = (v.endpoint ?? `https://s3.${region}.amazonaws.com`).replace(/\/$/, "");
    const url = (key: string) => `${endpoint}/${encodeURIComponent(bucket)}/${key.split("/").map(encodeURIComponent).join("/")}`;
    const creds = { region, service: "s3", accessKeyId: v.accessKeyId, secretAccessKey: v.secretAccessKey, ...(v.sessionToken ? { sessionToken: v.sessionToken } : {}) };
    const call = async (method: "GET" | "PUT" | "DELETE", key: string, opts: { bytes?: Buffer; sha256?: string; contentType?: string } = {}) => {
      const payloadHash = opts.sha256 ?? createHash("sha256").update("").digest("hex");
      const headers: Record<string, string> = { "x-amz-content-sha256": payloadHash, ...(opts.contentType ? { "content-type": opts.contentType } : {}) };
      const signed = signV4({ method, url: url(key), body: "", payloadHash, headers, now: new Date(c.now()), ...creds });
      // The injected transport speaks GET/POST/PUT/DELETE (no HEAD), so head() reads the object with GET and reports its headers.
      const r = await c.transport({ method, url: url(key), headers: { ...headers, ...signed }, ...(opts.bytes ? { bodyBytes: opts.bytes, body: "" } : {}), timeoutMs: 30_000 });
      return r;
    };
    const check = (status: number) => { if (status === 403 || status === 401) throw new ProviderCallError("UNAUTHORIZED"); if (status === 429 || status === 503) throw new ProviderCallError("RATE_LIMITED"); if (status >= 500) throw new ProviderCallError("PROVIDER_UNAVAILABLE"); if (status >= 400) throw new ProviderCallError("REJECTED"); };
    return {
      async put(i) { const r = await call("PUT", i.key, { bytes: i.bytes, sha256: i.sha256, contentType: i.contentType }); check(r.status); return { etag: r.headers.etag?.replace(/"/g, "") }; },
      async get(i) { const r = await call("GET", i.key); if (r.status === 404) return null; check(r.status); return { bytes: Buffer.from(r.body, "latin1"), contentType: r.headers["content-type"] ?? "application/octet-stream" }; },
      async head(i) { const r = await call("GET", i.key); if (r.status === 404) return null; check(r.status); return { key: i.key, sizeBytes: Number(r.headers["content-length"] ?? Buffer.byteLength(r.body, "latin1")), contentType: r.headers["content-type"] ?? "application/octet-stream", etag: r.headers.etag?.replace(/"/g, "") }; },
      async delete(i) { const r = await call("DELETE", i.key); if (r.status === 404) return { deleted: false }; check(r.status); return { deleted: true }; },
      async signedUrl(i) { if (i.expiresSeconds < 1 || i.expiresSeconds > MAX_URL_SECONDS) throw new ProviderCallError("INVALID_REQUEST"); return presignV4({ method: "GET", url: url(i.key), expiresSeconds: i.expiresSeconds, now: new Date(c.now()), ...creds }); },
      async health() { try { const r = await call("GET", "__health__"); return { ok: r.status === 404 || r.status === 200, ...(r.status === 404 || r.status === 200 ? {} : { code: `HTTP_${r.status}` }) }; } catch (e) { return { ok: false, code: (e as ProviderCallError).code }; } },
    };
  },
};
/** Object-store family. Not in FAMILIES until channel-config has an `object_store` channel and a bucket per environment exists. */
export const objectStoreFamily: FamilyDef<ObjectStorePort> = { family: "object_store", channel: "object_store", label: "Clinical file store", fixture, vendors: { s3_compatible: s3 }, readOnly: ["get", "head", "signedUrl", "health"], probe: (p) => p.health() };
