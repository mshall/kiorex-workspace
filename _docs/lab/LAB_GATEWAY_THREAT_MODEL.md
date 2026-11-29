# Kiorly Lab Gateway: threat model

30 Nov 2026. Scope: the agent in `kiorly-lab/apps/gateway`, the lab PC it runs on, and its link to the Lab API. Out of scope: the Lab API internals (ADR-081), analyzer firmware, the lab LAN's own controls. Method: assets, trust boundaries, STRIDE-style walk. This is an engineering analysis, not a security audit or penetration test; none has been done.

## Assets
PHI in transit and at rest on the lab PC (results, patient and specimen ids); the gateway credential (can post results for the lab's instruments); the queue key; the integrity of results (a forged or replayed result is a patient-safety issue); availability (loss of results); the release signing key (code execution on every lab PC).

## Trust boundaries
1. Analyzer network → agent listener (untrusted bytes, semi-trusted peers).
2. Agent → internet → Lab API (TLS, hostile network).
3. Lab PC OS and local users → agent files and status page.
4. Release machine → lab PC (supply chain).

## Threats and controls
| # | Threat | Control in the agent | Residual risk |
|---|---|---|---|
| T1 | Someone on the lab LAN sends forged results to the listener | Optional peer IP allow-list; bind to the analyzer-network address (wildcard bind refused); connection cap; idle timeout; size limits. The Lab still applies specimen matching, QC gate and dual control. | The analyzer protocols have no authentication; anyone who can spoof an allowed IP on the LAN can inject. Network segmentation is the real control (lab responsibility). |
| T2 | Malformed or oversize input crashes or exhausts the agent | Incremental decoders with a byte cap, structural checks, per-connection errors contained, dead-letter cap, queue caps with backpressure. | Fuzzing has not been done. |
| T3 | Internet attacker reaches the agent | No inbound internet port exists; only outbound HTTPS. Status page is loopback-only and checks the Host header. | A compromised lab PC or a misconfigured container publish can expose the listeners; documented. |
| T4 | Network attacker reads or alters uploads | HTTPS required by the config loader (http only for localhost). Additive request signature gives integrity and replay detection once the API verifies it. | The API does not verify signatures yet; today's integrity relies on TLS. Certificate pinning is not implemented. |
| T5 | Replay of a captured upload | Idempotency key = message hash; the API dedupes on `rawHash` and the key. Signature nonce and timestamp (once verified server-side). | A byte-identical legitimate re-run result is treated as a duplicate by design (ADR-081). |
| T6 | Theft of the disk or of backups exposes PHI | AES-256-GCM per message, file name as AAD, credentials and worklists sealed; no plaintext PHI in logs or status. Key from env, credential file or OS keychain. | The key and the data live on the same machine: a root or administrator attacker on the running PC can use the agent's key. Full-disk encryption is still required. Folder-exchange input files are plaintext until consumed (deleted by default); `archive` mode keeps plaintext and is discouraged. |
| T7 | Tampering with queue files | GCM authentication; failures move the file to `corrupt/` and are counted. | An attacker with the key can forge entries; deleting files is detectable only by the device's own records and the Lab's counts. |
| T8 | Credential theft | Sealed at rest; never logged; never on a command line; per-gateway so one site's loss does not expose another; 90-day expiry, rotation without downtime, instant revocation, stop-and-say behaviour. The credential only allows posting for the gateway's own site's instruments (ADR-081). | A stolen credential is valid until revoked. Revocation is noticed by the agent only when it tries to upload. |
| T9 | Poisoned update | Ed25519 signed manifest, pinned keys, key revocation list, per-file hashes, no downgrade, path-escape refusal; verification happens before anything is staged. | The signing key is the crown jewel (see RELEASE.md). No automatic download or install exists yet; operators stage releases by hand. |
| T10 | Log or status data leak | Allow-list of primitive fields, deny-list of PHI keys, redaction of message-like strings, counts only on the status page. | A future developer adding a field named innocently; covered by a test that scans logs, status and disk after a full run. |
| T11 | DNS rebinding or browser attack against the local status page | Loopback bind, Host header check, GET only, CSP, no secrets on the page. | Local users can still read counts. |
| T12 | Data loss on power cut or crash | fsync of file and directory before ACK; atomic rename; temp files cleaned at start; sequence continues from disk. | Hardware that lies about fsync; UPS is advised. |
| T13 | Time manipulation breaks freshness checks | Signature skew window is 5 minutes (server side). | A lab PC with a wrong clock will have signed requests refused once verification is on; time sync is an install requirement. |
| T14 | Insider on the lab PC disables logging or the agent | Out of scope for the agent; OS-level controls. | Accepted; the Lab sees `lastSeenAt` per gateway. |
| T15 | Wrong result attributed to a patient | The agent never rewrites ids, codes or units; mapping and matching are in the Lab with an unmatched queue. | Unit escapes and unit/analyte mismatches are not caught by the API today (follow-ups). |

## Not covered
Instrument-side security, physical access to the lab PC, the Lab API's multi-tenant isolation, denial of service at the cloud, supply-chain attacks on Node.js itself (the agent has no npm runtime dependencies to attack; the OS and Node must be patched), and any regulatory classification of the software (requires counsel).
