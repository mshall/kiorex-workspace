# FD-R07 — Teleradiology scope (founder 7 Dec 2026)

Flag: `radiology.teleradiology` — **launch-locked OFF** until counsel + centre licence evidence.

## Permitted (IN)

- Transmit digital studies (CT, MRI, XR, …) to a remote reporting site for:
  - night-hawk / on-call coverage
  - primary interpretation by an **Egypt-licensed** radiologist
  - subspecialty second opinion
- Shared reading worklists across **Egypt** centres with credential checks

## Restricted (OUT)

- Final binding clinical report by a radiologist **outside Egypt** for an Egypt patient
- Using teleradiology to **replace** the mandatory on-site licensed radiologist and radiographer at the acquisition facility (MOH Radiology / Medical Imaging Standard)
- Storing or processing imaging PHI outside Egypt without a specific regulatory exemption

## Liability

- Final report requires sign-off by a **licensed radiologist** (Egypt licence for Egypt patients)
- Medico-legal liability rests with **both** the signing radiologist **and** the local healthcare facility that acquired the images

## Engineering bounds

- No product path that marks a foreign unsigned/unlicensed report as FINAL for EG
- Data plane stays on EG residency cell by default
- Marketplace/teleradiology partner listing is optional and never forced
