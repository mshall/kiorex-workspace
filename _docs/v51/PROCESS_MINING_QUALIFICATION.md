# Process mining qualification (V5.1 Part 11)

Evidence label: engine BUILT, FIXTURE_TESTED on synthetic events (`process-mining.ts`). Not fed by real operational events; no UI.

- Privacy by construction: the event type has no field for keystrokes, screenshots, location or an individual employee; events carrying one are rejected (asserted), not silently stripped. Actors are roles only.
- Discovery ranks activities by manual frequency x manual minutes x (1 + rework + exception) x data readiness / complexity.
- Judgement-heavy and R4 (clinical, identity, regulated) activities are listed but never recommended; every suggestion has `autoActivate:false` and `requiresReview:true`.
- Bottlenecks (average wait between steps), handovers, rework and exception rates are computed.
- Conformance flags missing and repeated steps, approval bypass, unusual delay and exceptions without a reason. Every deviation is `REQUIRES_REVIEW`: a deviation is not misconduct.

Limits: ranking weights are an engineering default, not calibrated on real data. Real evaluation needs approved pilot event data.
