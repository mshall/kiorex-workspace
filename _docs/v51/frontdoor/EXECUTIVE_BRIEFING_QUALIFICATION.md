# Executive briefing qualification (V5.1 Parts 21, 120-123)

Labels: **BUILT**, **FIXTURE_TESTED**. `platform/engines/executive-briefing.ts` extends the V4.2 financial briefing (`fi-briefing.ts`) with operations content; the financial headline metrics still come from Financial Intelligence.

- Cadences: morning, end of day, weekly, monthly. "Today" and the send hour are computed in the organisation's own IANA timezone (Cairo, Riyadh, Dubai tested; daylight saving handled by `Intl`).
- **No hiding**: every unresolved item, failed automation and critical exception is listed; zeros are printed; an unavailable figure says "not available" and counts as needing attention. `unresolvedCount` is derived from the lines the recipient can see.
- **Role visibility**: owner, manager, finance, clinical lead, reception each see only their set; finance never sees clinical approvals, reception never sees money, clinical detail only for owner and clinical lead.
- Delivery: MessagingHub request with counts only (`local_date`, `unresolved_count`), one per organisation, branch, local day, cadence, recipient and role; `dryRun` on by default. Detail is read in the app.
- Arabic (RTL) and English produce the same lines.

Not done: nothing schedules these yet and no screen shows them; weekly and monthly operational trend lines and forecasts are not built (only the V4.2 financial weekly exists); accuracy against real facts is untested because no product feeds `OpsFacts` yet.
