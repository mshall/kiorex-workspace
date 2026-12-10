# Template rights and provenance (master prompt section 2). Not legal advice.

## What the published licence says
Sources: https://uberdesigner.ai/license (updated 24 Oct 2026) and https://uberdesigner.ai/terms (updated 26 Nov 2026), read 10 Dec 2026. The design folder holds no licence file, which is why earlier reports said none existed. Keep a dated copy of both pages with the purchase receipt, privately.

| Question | Published term | Our reading |
| --- | --- | --- |
| Commercial use | Needs a monthly or yearly plan at the time a template is taken | Depends on evidence F1 |
| Number of products and projects | Unlimited personal, commercial and client projects with a plan | Kiorex, Kiorly and future verticals are covered |
| Modification | Text, images, colours, layout and code may be changed | Adaptation allowed |
| SaaS and compiled browser delivery | Publish and sell the websites and products built from them | Compiled, adapted output in our own product is allowed |
| Redistribution | No resale, sharing or redistribution of prompts, project files or Figma files; no public posting | No template file, and no substantial adapted source, in a public repository |
| Account | One account per person; do not share it | Collaborators never get the account |
| After the plan ends | What was built and downloaded stays usable; new commercial projects need an active plan | Record plan dates |
| Fonts and images | Fonts free to redistribute under their own licences; images made by the vendor, AI-generated with commercial rights, or free-licensed | Keep font notices |
| Private repository shared with collaborators; one internal engine used by several products; AI coding agents | **Not stated** (the vendor offers an MCP route, so agent use appears contemplated) | Ask in writing (F2) |

## Founder evidence still needed
- **F1.** The plan (monthly or yearly) that was active on the download date of each archive, with the receipt kept privately. The master prompt says the templates were purchased; no receipt has been seen.
- **F2.** Written answer from support@uberdesigner.ai on: a private repository or package that collaborators can read; one shared internal engine used by several of our products; AI coding agents working on the files.
- **F3.** Which BodyParts3D release produced `anatomy.glb` (CC BY 4.0 as the README says, or CC BY-SA 2.1 JP as the file says).

Until F1 is recorded, template source is not integrated into any further product build; the independent implementations stay.

## Permitted route once F1 is recorded (design, not yet built)
Public repositories hold only an interface and a stub. Adapted scene code lives in one private package, built and uploaded to private object storage, pinned by version and SHA-256, fetched only by authorised builds: the pattern already running for `@kiorex/health-twin` (`scripts/build-web.sh` in the consumers). A missing package builds the product with the independent fallback; rollback is changing the pin back. Untouched vendor project files are not committed anywhere new. Creating a private repository (for example `kiorex-premium-components`) needs the founder's approval.

## Exposure check (10 Dec 2026)
`check-vendor-source.sh` compares every blob in a repository's full history with 436 files from the purchased archives: **no exact copy** in kiorex-workspace, clinics-management, kiorex-account, kiorex-platform, kiorly, kiorly-dental, kiorly-pharmacy, kiorly-lab or kiorly-radiology. It does not detect adapted or minified code. `kiorex-health-twin` (private) holds the untouched Sagitta and Sulcara projects as comparison baselines; anyone added to that repository receives them, so keep it founder-only until F2.

## Open items
- Health Twin compiled bundles already reach signed-in browsers (test and the live pilot). Allowed for a built product if F1 holds; the F3 conflict affects it too.
- Attribution: BodyParts3D credit must appear in each product that shows the model, including any public preview.
- Dependency licences (production, from lockfiles): kiorex-platform, kiorex-account, kiorly-lab and kiorly-pharmacy list only permissive licences (MIT, ISC, BSD, Apache-2.0, 0BSD, PSF, OFL); entries without a declared licence are our own packages. The clinics-management lockfile could not produce an SBOM (`npm sbom`: invalid minimatch peer range).
- Continuous integration does not yet run the vendor-file check in the product repositories.

Per-family hashes, third-party parts and status: `LICENSE_MANIFEST.json`.
