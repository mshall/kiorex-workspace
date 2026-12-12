# Automation template security report (V5.1 Part 33, 160-164)

Evidence label: FIXTURE_TESTED rules (`automation-studio.ts`, `automation-policy.ts`). Third-party marketplace (P2): not built, not activated.
- A template must bind at least one registered executable action; empty templates are refused.
- A template containing a provider tax submission/filing/payment/portal/signing action is refused at `add`; the same ids cannot be registered as actions or appear in workflow definitions or agent tool lists.
- No shell, raw SQL, arbitrary HTTP or code-execution action can be registered.
- Publication needs the independent reviews its risk requires; the author cannot review or publish.
- Install grants no permission and starts nothing; activation needs qualification and qualified integrations.
- Customer configuration cannot touch locked fields, lower the tier, or change approval, audit or tax settings.
Not covered: code/configuration review tooling for partners, sandbox evaluation, signed template packages.
