# Pharmacy procurement qualification (V5 Part 5 and V5.1)

Dated 12 Dec 2026. Repository `mshall/kiorly-pharmacy`. Labels: BUILT, FIXTURE_TESTED, DEPLOYED, UNVERIFIED.

| Capability | State | Evidence |
|---|---|---|
| Min/max reorder suggestions | BUILT, existing | `suppliers.service.ts` suggestions; forecast can only raise the order-up-to level |
| Draft purchase orders from suggestions | BUILT, existing | `createPosFromSuggestions` creates DRAFT POs; unit cost is last lot cost or 0 to be edited |
| Supplier effective-cost comparison | BUILT, FIXTURE_TESTED | `profit-center.core.ts` `compareQuotes`, 18 tests; not wired to an endpoint |
| Draft-only recommendation on the shared engine | BUILT, FIXTURE_TESTED, DEPLOYED to kx-test | `GET /profit-center/procurement-draft`, flag `pharmacy.procurement_draft` OFF and launch-locked, PR 19; 5 tests |
| Automatic order submission | NOT POSSIBLE by design | Policy has auto purchase off and no qualified supplier integration; `decideOrder` cannot return AUTO_SUBMIT |
| Three-way match | BUILT, existing | `purchasing/three-way-match.ts`; stays authoritative |
| Duplicate supplier invoice detection | BUILT, FIXTURE_TESTED | `findInvoiceDuplicates`; not wired |
| OCR invoice draft | MISSING | provider stays mock; output would be a draft until validated |
| Quotation table | MISSING | recommendation prices are the last received lot cost, stated in the response |
| Budget limit | MISSING | recommendation passes no budget cap and says so; a real budget source is needed before any approval tiering |

Not claimed: any supplier integration, price accuracy, or order automation.
