# Customer-experience automation report (V5.1 Parts 19, 111-114)

Labels: **BUILT**, **FIXTURE_TESTED**. Engine `platform/engines/cx-automation.ts`; tests in `platform/test/cx-and-briefing.test.ts`.

- **Journey messages** (welcome, confirmation, reminder, preparation, booking change, order update, availability update, result ready, follow-up, complaint acknowledgement, feedback invitation) become MessagingHub requests (template key and variables only, `dryRun` on). Consent and opt-out per channel are absolute; an unapproved template or missing locale never sends; one message per journey step (idempotent key); quiet hours defer (also across midnight) and urgent safety never waits.
- **Clinical detail** only on the secure in-app channel; any other channel gets nothing rather than a leak (the neutral "something is ready" template may use a consented channel).
- **Complaints**: categorised in Arabic and English, routed to the responsible team with an SLA, visible to management and never hidden; marketing sees counts by neutral category and never the words, the person or a clinical incident.
- **Feedback honesty**: `publishedRating` counts every rating; there is no exclusion path (`excluded` is always 0).
- **CX intelligence**: repeated complaints, slow response, no-shows, unresolved requests, manual follow-up volume and incomplete journeys, each with a recommended action and never an automatic change.

Not done: no screen or API; no live template approval at the provider; WhatsApp templates need provider approval; quiet-hour windows use a fixed offset (no daylight-saving table) so Egypt's summer time must be set per organisation. Not measured: any effect on satisfaction.
