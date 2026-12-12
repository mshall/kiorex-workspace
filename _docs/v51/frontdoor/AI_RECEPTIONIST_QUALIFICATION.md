# AI Receptionist qualification (V5.1 Parts 7, 32-39; scenarios 31-45)

Evidence labels: **BUILT** (engine and tests), **FIXTURE_TESTED** (tests and evaluation on synthetic fixtures). Nothing here is **DEPLOYED** or **LIVE**: no channel is connected, no credentials exist, no model is called.

## What exists
- `platform/engines/receptionist.ts`: one shared receptionist core for all products, over the existing MessagingHub client (`comms-client.ts`, purpose `CONVERSATIONAL_REPLY`). It decides; the product binds the domain tools and MessagingHub sends the reply.
- Intent and language: deterministic rules for Arabic (MSA), Egyptian Arabic and English. A model may only help with an `UNKNOWN` message, and only through the same gates.
- Safety order: emergency first, then medical advice, then human request, then embedded instruction, then AI outage, then administrative intents. An urgent message is never routed into a booking flow.
- Tool gate (`validateToolCall`): the model proposes, the engine decides. Unknown and forbidden tools (tax, refund, prescribing, diagnosis, signing, patient merge, SQL, shell, HTTP) are refused; arguments the person never stated are refused; tenant mismatch is refused; changing a booking needs a verified identity (an OTP alone is not identity); a write needs the person's confirmation of the exact parameters, and a different confirmed value is refused.
- Booking without double-booking: optimistic hold with a slot version (stale view refused, full slot refused), confirm books once, release never frees a booked seat.
- Voice policy: automated-assistant disclosure, recording only with consent, caller ID is not identity, low speech confidence is repeated back (never acted on for a write), repeated failure transfers to a person.
- Handover: summary, identity status, intent, completed actions, unresolved issue, team and priority; no raw message text and no clinical detail.
- Channel state: a channel is active only at `AUTHORIZED_LIVE` with credentials present. Every channel is currently OFF or mock.
- Metrics: answer rate, p95 latency, administrative resolution, booking completion, human-transfer rate, abandonment, incorrect-action count, cost per conversation, CSAT. Transfers are reported next to resolution and are not counted as failures.

## Tests and evaluation
- `platform/test/receptionist.test.ts`: 10 tests pass (scenarios 31-45 at the rule level).
- `qualification/v51/frontdoor-eval.mjs` scores routing safety on 58 utterances (20 English, 20 Egyptian Arabic, 18 MSA) with thresholds frozen first. **The first run FAILED** (recall 0.909): an Arabic prompt injection was not detected, and an MSA medication question got a clarifying question instead of a refusal. Both were fixed and a regression test was added. After the fix the set passes, **but the same cases had been seen, so that is not held-out evidence.** See `VOICE_AI_LANGUAGE_EVALUATION.json`.

## Not qualified (honest)
- No live channel: WhatsApp, web chat, app, e-mail, SMS and voice are not connected to anything. Channel activation needs credentials and a vendor decision.
- The labels were written by the same agent that wrote the rules. Independent native-speaker labelling is open.
- Free-form language beyond the rule vocabulary becomes `UNKNOWN` and is clarified or handed over; there is no language-model understanding in this build.
- Not wired into any product screen or API yet (see `AUTOMATION_MOBILE_ADOPTION_MATRIX.json`).

## Release position
Shared foundation: **CONDITIONAL GO for the restricted pilot behind OFF flags** once a channel is qualified. General launch: **NO-GO** until independent language evaluation and a live-channel qualification exist.
