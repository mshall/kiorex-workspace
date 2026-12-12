# Medical device and supplier compatibility matrix (V5 Part 15), 12 Dec 2026

Status of every row: **UNVERIFIED**. No device, analyzer, modality or supplier was tested, and no vendor documentation was reviewed. This matrix lists protocol families to qualify, not products Kiorly works with. Claims about specific makes or models are prohibited until a row reaches SANDBOX_QUALIFIED with evidence (see `SHARED_SERVICES_CONTRACTS.md` section 3).

| Family | Protocol | Lifecycle state | Evidence needed for next step |
|---|---|---|---|
| Laboratory analyzers / LIS | HL7 v2 (ASTM as fallback) | DISCOVERED | Vendor interface document, then fixture messages |
| Imaging modalities / PACS | DICOM, DICOMweb | DISCOVERED | Conformance statement per device |
| Vitals / bedside devices | FHIR or vendor API | DISCOVERED | Vendor document |
| Supplier price and stock feeds | CSV / API, per supplier | DISCOVERED | Sample feed from the supplier, with consent |

Egypt-local suppliers and devices: no registry entries exist yet; to be added only from documents the supplier provides.
