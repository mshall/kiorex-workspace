import { createHash, createHmac } from 'node:crypto';

/**
 * Minimal AWS Signature Version 4 signer (no @aws-sdk: ADR-028 keeps the SDK inside src/platform/adapters). Pure function of its inputs so it is unit-tested
 * against AWS's published "get-vanilla" / "post-vanilla" test vectors. Used by SES v2 and Amazon Location over plain HTTPS.
 */
export interface SigV4Input { method: string; url: string; body: string; region: string; service: string; accessKeyId: string; secretAccessKey: string; sessionToken?: string; headers?: Record<string, string>; now?: Date; /** Hex SHA-256 of the payload when the body is binary or not hashed by the caller (S3: also sent as x-amz-content-sha256), or 'UNSIGNED-PAYLOAD'. Default: sha256(body). */ payloadHash?: string }

const sha256 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const hmac = (k: Buffer | string, s: string) => createHmac('sha256', k).update(s, 'utf8').digest();
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export function signV4(i: SigV4Input): Record<string, string> {
  const u = new URL(i.url);
  const d = (i.now ?? new Date()).toISOString().replace(/[:-]|\.\d{3}/g, ''); // YYYYMMDDTHHMMSSZ
  const day = d.slice(0, 8);
  const hdrs: Record<string, string> = { ...Object.fromEntries(Object.entries(i.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v.trim()])), host: u.host, 'x-amz-date': d };
  if (i.sessionToken) hdrs['x-amz-security-token'] = i.sessionToken;
  const names = Object.keys(hdrs).sort();
  const canonicalHeaders = names.map((n) => `${n}:${hdrs[n]}\n`).join('');
  const signedHeaders = names.join(';');
  const query = [...u.searchParams.entries()].map(([k, v]) => [enc(k), enc(v)] as const).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('&');
  const path = u.pathname.split('/').map((s) => enc(decodeURIComponent(s))).join('/') || '/';
  const canonical = [i.method.toUpperCase(), path, query, canonicalHeaders, signedHeaders, i.payloadHash ?? sha256(i.body)].join('\n');
  const scope = `${day}/${i.region}/${i.service}/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', d, scope, sha256(canonical)].join('\n');
  const key = hmac(hmac(hmac(hmac(`AWS4${i.secretAccessKey}`, day), i.region), i.service), 'aws4_request');
  const signature = createHmac('sha256', key).update(toSign, 'utf8').digest('hex');
  const out: Record<string, string> = { 'x-amz-date': d, authorization: `AWS4-HMAC-SHA256 Credential=${i.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}` };
  if (i.sessionToken) out['x-amz-security-token'] = i.sessionToken;
  return out;
}

/** `eu-central-1` from `email.eu-central-1.amazonaws.com` / `places.geo.eu-central-1.amazonaws.com`; undefined when not an AWS host. */
export const awsRegionFromHost = (host: string): string | undefined => /\.([a-z]{2}(?:-[a-z]+)+-\d)\.amazonaws\.com(?:\.cn)?$/.exec(host)?.[1];

/**
 * Query-string (presigned) URL, SigV4 (S3 "Authenticating Requests: Using Query Parameters"): only `host` is signed and the payload is UNSIGNED-PAYLOAD.
 * Pure: unit-tested against AWS's published S3 presigned GET example. `expiresSeconds` 1..604800.
 */
export function presignV4(i: { method: string; url: string; region: string; service: string; accessKeyId: string; secretAccessKey: string; sessionToken?: string; expiresSeconds: number; now?: Date }): string {
  if (!Number.isInteger(i.expiresSeconds) || i.expiresSeconds < 1 || i.expiresSeconds > 604_800) throw new RangeError('expiresSeconds 1..604800');
  const u = new URL(i.url);
  const d = (i.now ?? new Date()).toISOString().replace(/[:-]|\.\d{3}/g, ''); const day = d.slice(0, 8); const scope = `${day}/${i.region}/${i.service}/aws4_request`;
  u.searchParams.set('X-Amz-Algorithm', 'AWS4-HMAC-SHA256'); u.searchParams.set('X-Amz-Credential', `${i.accessKeyId}/${scope}`); u.searchParams.set('X-Amz-Date', d);
  u.searchParams.set('X-Amz-Expires', String(i.expiresSeconds)); if (i.sessionToken) u.searchParams.set('X-Amz-Security-Token', i.sessionToken); u.searchParams.set('X-Amz-SignedHeaders', 'host');
  const query = [...u.searchParams.entries()].map(([k, v]) => [enc(k), enc(v)] as const).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('&');
  const path = u.pathname.split('/').map((s) => enc(decodeURIComponent(s))).join('/') || '/';
  const canonical = [i.method.toUpperCase(), path, query, `host:${u.host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const toSign = ['AWS4-HMAC-SHA256', d, scope, sha256(canonical)].join('\n');
  const key = hmac(hmac(hmac(hmac(`AWS4${i.secretAccessKey}`, day), i.region), i.service), 'aws4_request');
  return `${u.origin}${path}?${query}&X-Amz-Signature=${createHmac('sha256', key).update(toSign, 'utf8').digest('hex')}`;
}
