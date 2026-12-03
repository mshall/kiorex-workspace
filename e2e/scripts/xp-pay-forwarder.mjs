#!/usr/bin/env node
// xp private stack only: the https front of the products' Kiorly Pay callback receivers.
// The platform control plane accepts only https product callback URLs (control-plane.ts). This loopback server holds a self-signed certificate made for this stack
// (the platform trusts it through NODE_EXTRA_CA_CERTS, on this stack only) and relays every request BYTE FOR BYTE (method, path, signed headers, raw body) to the
// product's own http port. Nothing is parsed, re-signed or answered here: the product's answer is passed back unchanged, so a refused signature stays refused.
// Usage: node xp-pay-forwarder.mjs <port> <key.pem> <cert.pem> <prefix>=<http base> ...   e.g. clinic=http://localhost:4952
import { createServer } from 'node:https';
import { readFileSync, appendFileSync } from 'node:fs';

const [port, keyFile, certFile, ...routes] = process.argv.slice(2);
const map = Object.fromEntries(routes.map((r) => { const i = r.indexOf('='); return [r.slice(0, i), r.slice(i + 1).replace(/\/+$/, '')]; }));
const log = process.env.XP_PAY_FORWARDER_LOG;
const HOP = new Set(['host', 'connection', 'keep-alive', 'transfer-encoding', 'content-length']);

createServer({ key: readFileSync(keyFile), cert: readFileSync(certFile) }, (req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', async () => {
    const m = /^\/([a-z]+)(\/.*)$/.exec(req.url ?? '');
    const base = m && map[m[1]];
    if (!base) { res.writeHead(404).end(); return; }
    const headers = {};
    for (const [k, v] of Object.entries(req.headers)) if (!HOP.has(k) && v !== undefined) headers[k] = Array.isArray(v) ? v.join(', ') : v;
    const body = Buffer.concat(chunks);
    try {
      const r = await fetch(base + m[2], { method: req.method, headers, ...(body.length ? { body } : {}), signal: AbortSignal.timeout(10_000) });
      const out = Buffer.from(await r.arrayBuffer());
      if (log) appendFileSync(log, `${new Date().toISOString()} ${req.method} /${m[1]}${m[2]} -> ${r.status} ${headers['x-kiorly-event-id'] ?? ''}\n`);
      res.writeHead(r.status, { 'content-type': r.headers.get('content-type') ?? 'application/json' }).end(out);
    } catch (e) {
      if (log) appendFileSync(log, `${new Date().toISOString()} ${req.method} /${m[1]}${m[2]} -> 502 ${String(e?.cause?.code ?? e)}\n`);
      res.writeHead(502).end();
    }
  });
}).listen(Number(port), '127.0.0.1', () => console.log(`xp pay forwarder https://localhost:${port} -> ${JSON.stringify(map)}`));
