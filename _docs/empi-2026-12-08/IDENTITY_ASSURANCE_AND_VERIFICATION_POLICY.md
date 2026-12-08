# Identity Assurance and Verification Policy

**Internal framework only.** Do not claim NIST IAL, eIDAS, or Egyptian government verification compliance from this document alone.  
**Implementation:** `@kiorex/patient-identity` `assessAssurance` / `OPERATION_MIN_ASSURANCE` (0.2.0).

## Levels

| Level | Meaning | Typical evidence |
|-------|---------|------------------|
| IA0 | Unknown / temporary | None |
| IA1 | Self-reported | Demographics entered |
| IA2 | Contact or account verified | OTP or authenticated session |
| IA3 | Strong identity evidence | Document examined/authenticated or authorized electronic (when live) |
| IA4 | High assurance | IA3 + holder verification + fraud controls |

## Hard rules

1. **OTP ≠ legal identity.** Contact verification alone stops at IA2.  
2. **Format-valid national ID ≠ authenticated document.** Structure checks are not government proof.  
3. **Probabilistic match ≠ link.** See `evaluateLinkingAuthorization`.  
4. **Identity link ≠ clinical access.** Separate consent / grant domain.  
5. **Conflicting verified evidence** caps assurance at IA1 until resolved.  
6. Biometrics require separate necessity + privacy approval; not a general registration requirement.  
7. Live eKYC / government adapters stay **disabled** until agreements, credentials, security review, and legal qualification.

## Operation minimums (defaults)

| Operation | Min level |
|-----------|-----------|
| Marketplace browse | IA0 |
| Account register | IA1 |
| Routine appointment | IA1 |
| Link historical records | IA3 |
| Cross-provider clinical access | IA3 (+ separate access auth) |
| Surgical coordination | IA3 |
| Insurance service | IA2 |
| Sensitive prescription | IA2 |
| International patient | IA3 |

Organization configuration **must not** lower cross-provider linking below these floors.
