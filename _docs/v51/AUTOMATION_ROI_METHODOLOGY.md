# Automation ROI methodology (V5.1 Part 35)

Engine: `automationValue` (capacity and straight-through) next to `fiRoi` (verified money). Both are pure and are not a ledger.

1. **Baseline first.** A workflow needs a recorded pre-automation baseline (volume, minutes per item, error rate, source, date). Without one the result is `NO_BASELINE`. Nothing is invented.
2. **Straight-through rate** = items completed with no human touch / all eligible items initiated. Assisted, pending approval, exceptions, failed and abandoned items stay in the denominator. If the buckets do not add up to the initiated count the rate is `NOT_MEASURABLE`. Eligibility coverage (initiated / all eligible volume) is reported separately. Mandatory clinical review workflows are not counted as zero-touch.
3. **Gross time avoided** = handled items x baseline minutes per item minus observed residual manual minutes.
4. **Net capacity released** = gross minus review, correction and configuration/support minutes not already in the residual figure. Equivalent FTE uses an explicit monthly working-minutes assumption. It is capacity, not a number of people to dismiss, and not cash.
5. **Money** counts only through `fiRoi` at evidence state VERIFIED with references. Estimates, released working capital and capacity are shown apart and are never added to verified cash.
6. **No double counting.** Benefits sharing a `dedupeKey` collapse to one (verified first, then larger).
7. **Cost** includes automation execution cost and human exception workload; failed executions caused by a platform defect are not billed to the customer without an approved billing policy.
8. Success rate for qualification keeps failures in the denominator; zero failures in testing is not proof that none will occur.
