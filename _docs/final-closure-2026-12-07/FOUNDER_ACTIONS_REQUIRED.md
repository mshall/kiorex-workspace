# Founder actions required (living)

Updated as Wave 0/1 proceeds. Engineering continues without these where safely possible behind OFF flags.

## Immediate (blocks merge / evidence, not product enablement)

1. **Authorize push** of platform branch `feat/final-closure-w1-acq-security` (P0 redeem trust fix) — or merge via PR when CI `api` is healthy.  
2. **Unblock platform CI `api` hang** (or temporarily adjust required checks) so PR #10 (landing/OG) and future PRs can merge.  
3. **Do not enable** `kiorex.patient_acquisition_activation` / `patients.marketplace_acquisition` until counsel + pilot checklist.

## External / human gates (unchanged)

- Gate D: PSP sandboxes (Paymob / Fawry / Kashier).  
- Meta WhatsApp Business credentials + approved templates.  
- Egypt data residency / PDPC path.  
- Real KYC/KYB vendor selection.  
- App Store / Play accounts + device matrix.  
- Pilot provider selection for the 18-org closed pilot.

## Explicitly NOT authorized by Final Closure v3.0 alone

- Production or kx-test deploys.  
- Live invitations or real-money payments.  
- Flag enablement.  
- Force-push / history rewrite.  
- Touches to Dr Ahmed Shall live PHI.
