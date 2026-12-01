# @kiorex/engines

Capability-engine contracts shared by the Kiorex and Kiorly products (ADR-099). Pure, dependency-free and I/O-free: policy (E02), config precedence (E07), consent (E19), terminology (E20), care pathway (E21), clinical safety rules (E22), procurement and three-way match (E27), reconciliation (E32), claims (E34), engagement (E40), AI orchestration (E42), access-controlled retrieval (E43), event inbox (E46) and SLO burn rate (E50).

- **Source of truth:** `../platform/engines/*.ts`, tested by `../platform/test` (`cd platform && npm test`).
- **Build:** `node build.mjs` compiles to CommonJS and type declarations in `dist/`. `npm pack` makes `kiorex-engines-<version>.tgz`.
- **Consume:** copy the tarball into the product's `vendor/` and add `"@kiorex/engines": "file:../../vendor/kiorex-engines-<version>.tgz"`; then `import { procurement, reconcile, slo } from "@kiorex/engines"`.
- **Release rule:** always bump the version before re-packing; lock files record the tarball hash, so a same-version rebuild is silently ignored.
- **Consumers today:** Pharmacy (tier decision, three-way match), Lab (reconciliation matching, SLO maths). Not adopted by any product: the other engines.
