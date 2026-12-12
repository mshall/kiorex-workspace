# Template rights and provenance (master prompt section 2). Not legal advice.

## What the published licence says
Sources: https://uberdesigner.ai/license (updated 24 Oct 2026) and https://uberdesigner.ai/terms (updated 26 Nov 2026), read 10 Dec 2026. The design folder holds no licence file, which is why earlier reports said none existed. Keep a dated copy of both pages with the purchase receipt, privately.

| Question | Published term | Our reading |
| --- | --- | --- |
| Commercial use | Needs a monthly or yearly plan at the time a template is taken | Founder attested (below); not vendor-verified |
| Number of products and projects | Unlimited personal, commercial and client projects with a plan | Kiorex, Kiorly and future verticals are covered |
| Modification | Text, images, colours, layout and code may be changed | Adaptation allowed |
| SaaS and compiled browser delivery | Publish and sell the websites and products built from them | Compiled, adapted output in our own product is allowed |
| Redistribution | No resale, sharing or redistribution of prompts, project files or Figma files; no public posting | No template file, and no substantial adapted source, in a public repository |
| Account | One account per person; do not share it | Collaborators never get the account |
| After the plan ends | What was built and downloaded stays usable; new commercial projects need an active plan | Record plan dates |
| Fonts and images | Fonts free to redistribute under their own licences; images made by the vendor, AI-generated with commercial rights, or free-licensed | Keep font notices |
| Private repository shared with collaborators; one internal engine used by several products; AI coding agents | **Not stated** (the vendor offers an MCP route, so agent use appears contemplated) | Ask in writing (F2) |

## Founder attestation (10 Dec 2026): FOUNDER_ATTESTED
Relayed in writing by the coordinating session: the founder states that he bought these templates, holds full permission to use, modify and upload them, takes full responsibility for the rights, and requires all of them to be used. **No purchase terms or receipt are on file** (he can add them later), so this is an owner attestation, not vendor verification. It replaces the earlier hold on using template source. Third-party fonts, photos and models inside the templates keep their own licences.

### Reaffirmed 12 Dec 2026 (FOUNDER_ATTESTED)
Source: the founder's own message in the coordinator chat on 12 Dec 2026, in Arabic, recorded by the coordinating session at his request. Meaning: he bought the templates (including Sagitta and Sulcara), holds full ownership and intellectual-property rights, and orders all of them to be used, on his personal responsibility. Still no receipt on file; still an owner attestation, not vendor verification. It does not change third-party licences (BodyParts3D credit stays) or the private route.

## Still worth getting (not blocking)
- **F1.** The receipt showing the plan that was active when each archive was downloaded, kept privately.
- **F2.** Written answer from support@uberdesigner.ai on collaborator access, one shared engine used by several of our products, and AI coding agents. The published terms do not cover these.
- **F3.** Which BodyParts3D release produced the anatomy model (the README says CC BY 4.0, the file says CC BY-SA 2.1 JP). The attestation does not change a third party's licence; this stays open.

## The private route (built 10 Dec 2026)
`mshall/kiorex-premium-components` (private) holds the untouched archives, the extracted source, the adapted modules and the per-file usage ledger. Its compiled build is uploaded to private object storage as an immutable version, pinned by version and SHA-256, and fetched only by authorised deploys; public repositories hold only a loader, a fetch script and the pin. Without access, or with a wrong checksum, a build keeps the existing independent visuals. Rollback is restoring the previous pin. No new token is needed: product deploys already assume a role that reads the bucket. Verified so far: authorised fetch, refusal without credentials, refusal on a wrong checksum, no anonymous access. **Not yet verified:** a fetch inside a CI deploy.

Usage per template: [USAGE.md](USAGE.md).

## Exposure check (10 Dec 2026)
`check-vendor-source.sh` compares every blob in a repository's full history with 436 files from the purchased archives: **no exact copy** in kiorex-workspace, clinics-management, kiorex-account, kiorex-platform, kiorly, kiorly-dental, kiorly-pharmacy, kiorly-lab or kiorly-radiology. It does not detect adapted or minified code. `kiorex-health-twin` (private) holds the untouched Sagitta and Sulcara projects as comparison baselines; anyone added to that repository receives them, so keep it founder-only until F2.

## Open items
- Health Twin compiled bundles already reach signed-in browsers (test and the live pilot). Covered for the template by the attestation; the F3 conflict affects the anatomy model.
- Attribution: BodyParts3D credit must appear in each product that shows the model, including any public preview.
- Dependency licences (production, from lockfiles): kiorex-platform, kiorex-account, kiorly-lab and kiorly-pharmacy list only permissive licences (MIT, ISC, BSD, Apache-2.0, 0BSD, PSF, OFL); entries without a declared licence are our own packages. The clinics-management lockfile could not produce an SBOM (`npm sbom`: invalid minimatch peer range).
- Continuous integration does not yet run the vendor-file check in the product repositories.

Per-family hashes, third-party parts and status: `LICENSE_MANIFEST.json`.
