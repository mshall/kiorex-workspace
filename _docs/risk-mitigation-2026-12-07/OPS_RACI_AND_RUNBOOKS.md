# Operational RACI & runbooks (R11)

Roles are **functions**, not named employees. Unstaffed items are organizational blockers.

## RACI (R = responsible, A = accountable, C = consult, I = inform)

| Workflow | Founder/Product | Eng/SRE | Health ops | Clinical safety | Provider success | Privacy/Legal | Finance | Support |
|---|---|---|---|---|---|---|---|---|
| Tenant provisioning | A | R | C | I | C | C | I | I |
| Pilot setup | A | C | R | C | R | C | C | C |
| Migration import | A | C | R | C | R | C | I | C |
| Sev0/1 incident | A | R | C | C | I | C | I | R |
| Privacy request | A | C | C | I | I | R | I | C |
| Payment dispute | A | C | I | I | C | C | R | R |
| Clinical escalation | A | I | C | R | I | C | I | C |
| Credential re-verify | A | C | R | R | C | C | I | I |
| Customer exit / export | A | C | C | C | R | C | C | R |
| Flag enablement | A | R | C | C | I | C | I | I |

## Runbook index

1. **Provision tenant** — OB scripts; never grant unrestricted PHI to support.  
2. **Pilot org setup** — checklist in Provider Success; flags stay OFF until gate evidence.  
3. **Import dry-run** — Clinic import toolkit; clinical review before commit.  
4. **Incident** — severity map → page SRE → status note → postmortem template.  
5. **Data subject request** — compliance module; counsel for contested deletes.  
6. **Payment dispute** — reconcile ledger; PSP simulator locally; live PSP needs Gate D.  
7. **Safe exit** — authorized export; grace access; no withheld records.

## Staffing gaps (EXTERNAL)

- Dedicated provider success coverage outside founder  
- On-call SRE backup  
- Named privacy officer for Egypt launch  
- Clinical safety reviewer for AI claims  

## Training

AR/EN knowledge base incomplete. Synthetic non-founder rehearsal: **not executed this session** (script prepared as next action).
