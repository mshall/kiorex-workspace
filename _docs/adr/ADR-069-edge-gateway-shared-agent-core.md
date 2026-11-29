# ADR-069: Edge Gateway shares one agent core with the Lab Gateway

Status: Proposed (30 Nov 2026). Not implemented; design only.

**Decision.** One small outbound-only on-premises agent core (encrypted local queue, store-and-forward, retries, duplicate suppression by content hash plus message id, per-gateway credential with rotation, health heartbeat, remote configuration limited to connector settings, signed updates) with connector plug-ins: DICOM (C-STORE SCP, later MWL and MPPS), ASTM and HL7 (Lab). It is built once, in the Lab programme item L-P1-4, and radiology adds the DICOM connector. A compatibility matrix records per device model which operations are supported and the validation status (SIMULATED, PROTOCOL_TESTED, HARDWARE_VALIDATED). The gateway never controls modality hardware; remote control is out of scope and needs vendor support plus regulatory validation. Mutual TLS where the site network allows it; otherwise credential plus TLS. No inbound port on the site.
