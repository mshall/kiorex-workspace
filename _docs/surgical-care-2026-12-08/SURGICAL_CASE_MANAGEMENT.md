# Surgical case management

**API:** `GET/POST /api/v1/surgical-care/cases*` (flag `kiorex.surgical_care` OFF)  
**UI:** `/surgical-care`, `/surgical-care/cases/:id`

## Capabilities BUILT OFF

- Inquiry intake (no diagnosis)
- Coordinator assignment
- Clinician assessment outcomes (including UNSUITABLE ≠ sales failure)
- Clinical consent (separate from quotation acceptance)
- Workspace payload (quotes, travel, milestones)
- Complication escalation (not blocked by payment disputes)
- Companion registration without clinical access

Coordinator organizes care; does not make clinical decisions.
