# Landing pages V3.0: execution checkpoint (11 Dec 2026)

Labels: BUILT, FIXTURE_TESTED, DEPLOYED, UNVERIFIED. The programme text is kept outside the repositories.

## Waves 0 to 2

| Item | State | Evidence |
| --- | --- | --- |
| Template and asset inventory, rights register | BUILT | private repo `kiorly-premium-components`, `docs/` (PR 7) |
| `business.test.kiorly.com` bucket, CDN, DNS | DEPLOYED (infra) | workspace PR 16; targeted OpenTofu apply: 9 added, 2 changed, 0 destroyed |
| Business site published to that host | DEPLOYED | account PR 11 |
| URL registry: `kiorly.business` and planned target hosts | BUILT | `_docs/registry/service-url-registry.yaml`, validator passes |
| Nacre, Cell.core, Tallyn modules from the template source (`@kiorex/premium` 0.5.0) | FIXTURE_TESTED | local headless Chrome: light, dark, 360 px Arabic with reduced motion |
| Nacre in the patient site's assistant chapter | DEPLOYED | marketplace PR 44 |

## Reconciliation with Landing V2

V2 (see `../LANDING_PAGES_V2_REPORT.md`) is merged and deployed to test. Its seven effects were written from scratch because source reuse was
blocked. The founder has since attested the rights and a purchase receipt is on file, so V3 uses the original source through the private package.
The `_marketing/` effects stay as the fallback when the package is absent, and are replaced chapter by chapter, not removed in bulk.
Still open from V2: Safari, Firefox and real phones; live lead and plan checks; Arabic review by a native speaker; video comparison.

## Domains and cutover

Order: (1) `business.test` up; (2) plans, leads and sign-in checked there; (3) patient web moves to the `test.kiorly.com` apex; (4) the old
patient test host is retired. Step 3 is not started: until step 2 passes, the business site is published to both the apex and `business.test`.
Production DNS, the live Clinic pilot and any redirect from the old domain need the founder's own approval.

**Passport issuer.** Target `account.kiorly.com`. The issuer is NOT changed by this work. A change needs a plan covering existing subjects,
token validation, signing keys, clients, redirect and logout addresses, sessions, recovery and mobile sign-in, with no new user identities.

**Mobile identifiers** are owned by the mobile programme (`com.kiorly.app`, `com.kiorly.business`). No store link is shown until the apps are
published.

## Not done

Waves 3 to 9: patient and business information architecture and product pages, surgical and medical-travel pages, anatomy explorer, ecosystem
graph, intelligence showcases, pricing, onboarding, SEO routes, content configuration, analytics, qualification and the go/no-go matrix.
Public copy on the business site still carries the old name in places.

## Live checks (11 Dec 2026, headless Chrome and curl)

| Host | Result |
| --- | --- |
| `business.test.kiorly.com` | DEPLOYED: `/`, `/en/`, `/ar/` 200, own canonical, noindex and disallow-all robots; plans and lead configuration load; no console or HTTP errors; premium 0.4.1 families load |
| `test.kiorly.com` | still serves the business site, canonical now pointing at `business.test`; no errors |
| lead and plans CORS | preflight and GET allowed for both origins; no lead was submitted |
| `app.test.kiorly.com/signin` | 200 (sign-in itself not exercised) |
| patient test site | DEPLOYED: package 0.5.0, Nacre mounts at 1280 and 360 px with no errors or sideways scroll; new Kiorly header and footer marks (marketplace PR 46) |
| shell model credit | DEPLOYED: package 0.5.1 (marketplace PR 47), credit seen under the Nacre scene at 1280 px; present in the page text at 360 px. It was missing with 0.5.0 |

The business site stays on package 0.4.1; moving it to 0.5.0 and using the Tallyn module belongs to the business workstream.

## Patient side, Waves 3, 4 and 6 (11 Dec 2026)

Marketplace PRs 50 and 53, build `ad82d66f` on the patient test site.

| Item | Label | Evidence |
| --- | --- | --- |
| 23 information pages plus home, Arabic and English, 1280 and 360 px | DEPLOYED | 96 loads: rendered, correct direction, no sideways scroll, no old name, no console errors. One earlier run saw 502 responses for a short window right after the deploy; the re-run was clean |
| Surgery journey, body-area explorer, cell field on the home hero | DEPLOYED | exercised on the test site in headless Chrome |
| Travel journey, package comparison, passport timeline, family boundaries, assistant demo, connected journey | FIXTURE_TESTED | unit tests and local screenshots; their pages load on test, the controls were not all exercised there |
| Signed-in behaviour of /pharmacy, /dental, /telemedicine | FIXTURE_TESTED | not exercised on test |

Not done
- Privacy and terms pages: need counsel-approved text.
- 3D anatomy with rotation, zoom and layers: needs a licensed model and anatomical review. What is live is a plain outline.
- Prerendering and indexing of the new pages, sitemap entries and `/{lang}/{country}` market routes.
- The server-rendered public pages still say Kiorex; they move with the domain change.
- Live AI, store links, interest registration, payments: not enabled.
- Native Arabic and English editorial review of the new copy.
