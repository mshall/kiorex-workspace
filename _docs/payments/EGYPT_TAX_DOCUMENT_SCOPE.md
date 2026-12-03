# Egypt tax documents: what official sources say about healthcare (WS3 research note, 3 Dec 2026)

Status: reference research. **Not legal or tax advice, and not a build plan.** On 3 Dec 2026 the founder reaffirmed ADR-011 / FD-02: starting with Egypt, every healthcare provider is responsible for its own tax, and no product integrates with the Egyptian tax authority (or ZATCA, UAE FTA). This note records only what official sources say; the provider questions in section 5 are for each provider and its own adviser. Question 8 (Kiorex's own B2B invoices) is the one that concerns Kiorex.

Method: only official sources (eta.gov.eg, sdk.invoicing.eta.gov.eg, sdk.preprod.invoicing.eta.gov.eg, the ETA's official translation of VAT Law 67/2016). Each point has a label: **OFFICIAL-CONFIRMED** (read on an official page), **OFFICIAL-UNCLEAR** (the official source is ambiguous or could not be read in full), **NOT-FOUND** (no official source found). Search-engine snippets and consultancy pages were not relied on. Pages were read on 3 Dec 2026 and the publication dates shown are the ones printed on the pages.

## 1. The two systems

| System | Who it is for | Legal basis | Label |
|---|---|---|---|
| E-receipt (B2C, الإيصال الإلكتروني) | Sales to final consumers | Unified Tax Procedures Law 206/2020, Arts. 35 and 37, as cited by the ETA ([ETA news, 17 Dec 2023](https://eta.gov.eg/ar/news/mnzwmt-alfatwrt-alalktrwnyt-wmnzwmt-alaysal-alalktrwny)) | OFFICIAL-CONFIRMED (as cited by the ETA; the law text itself was not fetched) |
| E-invoice (B2B) | Sales between businesses | Ministerial Decision 188/2020 ([SDK start page](https://sdk.invoicing.eta.gov.eg/start/)) and Law 206/2020 | OFFICIAL-CONFIRMED |

The ETA page of 17 Dec 2023 states that not issuing electronic invoices and receipts counts as tax evasion.

## 2. Who is obliged, and how a business finds out

- **Mandatory phases are named lists.** Each phase is a decision with a list of named taxpayers attached. The phase pages name no sectors. Examples: e-receipt decisions 168/2023 (effective 15 Apr 2023), 396/2023 (15 Jul 2023), 225/2025 (15 Jul 2025) and 361/2025 (15 Nov 2025); e-invoice decisions are listed on [eta.gov.eg/en/node/103](https://www.eta.gov.eg/en/node/103). Label: OFFICIAL-CONFIRMED. The attached lists were not opened.
- **Checking whether a business is in scope.** It is in scope if its name appears in a decision's list. Search pages by registration number:
  - [e-receipt inquiry](https://www.eta.gov.eg/ar/ereceipt-inquiry)
  - [e-invoice inquiry](https://eta.gov.eg/ar/einvoice-inquiry)

  The ETA also notifies the taxpayer's registered email. Label: OFFICIAL-CONFIRMED.
- **Earlier and later e-receipt phases:** NOT-FOUND on official pages (phases 1 to 3 and 5 to 7, and anything after 9.1).

## 3. Healthcare

| Point | What the official source says | Label |
|---|---|---|
| A doctor's clinic dealing with patients | Treated as a sale to a final consumer, so the e-receipt system applies. Patient identity need not be given for services under EGP 150,000. A taxpayer may ask its tax office to postpone until e-receipt is applied to it ([ETA meeting with the Doctors' Syndicate, 7 Dec 2022](https://eta.gov.eg/ar/news/mnzwmt-alfatwrt-alalktrwnyt-16)) | OFFICIAL-CONFIRMED |
| Doctors' receipts and fees | Doctors post their prices and show the consultation fee on the patient's receipt (Circular 18/2018). Hospitals and centres where doctors work on their own account withhold 3% of fees, at least EGP 200 per case, and give the doctor a receipt (Decree 422/2021) ([ETA, 27 Feb 2023](https://www.eta.gov.eg/ar/news/wd-mjmwt-mn-alajraat-llatba-lltaml-balaysalat)) | OFFICIAL-CONFIRMED |
| ETA doctors' guide (insurer e-invoice vs patient e-receipt split) | A guide exists ([node/520](https://www.eta.gov.eg/en/node/520), 15 May 2023). Its PDF was too large to read, so its content is unverified | OFFICIAL-UNCLEAR |
| Clinics, pharmacies, labs or radiology named in a specific e-receipt phase | No official page names them | NOT-FOUND |
| Are VAT-exempt or non-VAT-registered businesses out of scope? | No official page excludes them. The ETA cites the Art. 37 duty as applying to every taxpayer. The e-receipt FAQ v24 (31 Jan 2024) is encrypted and could not be read | NOT-FOUND |
| VAT exemptions (Law 67/2016, exempt list, ETA official English translation updated 15 Jan 2023, [PDF](https://www.eta.gov.eg/sites/default/files/2024-02/Law-english-no.67-2016.pdf.pdf)) | Item 39: healthcare services, except plastic or weight-loss surgery for non-medical purposes. Item 55: pharmaceutical drugs and their inputs (amended by Law 3/2022). Item 32: prosthetics, dialysis equipment, vaccines and blood products. The binding text is the Arabic text in the Official Gazette, which was not fetched | OFFICIAL-CONFIRMED (translation) |

**Merchant types in the ecosystem, mapped to the evidence.** This is not a conclusion.

| Kiorex / Kiorly party | What sells to whom | What the official sources show | Adviser to confirm |
|---|---|---|---|
| Clinic or doctor (Kiorly Clinic, Nurse) | Services to patients (B2C), and to insurers or companies (B2B) | The e-receipt system covers clinics dealing with patients (7 Dec 2022). Medical services are VAT-exempt (item 39) | Is this clinic named in a list? Insurer share by e-invoice? |
| Pharmacy (Kiorly Pharmacy) | Drugs and goods to patients (B2C) | Drugs are VAT-exempt (item 55). No pharmacy-specific e-receipt statement found | Yes |
| Laboratory, radiology, dental | Services to patients (B2C) and to referrers or insurers | Nothing sector-specific found. Likely the same healthcare-services exemption (item 39) | Yes |
| Kiorex (platform) | Commission and fee invoices to provider organisations (B2B). Payment receipts to patients for deposits | Not addressed by any healthcare page. A platform fee is not a medical service | Yes: Kiorex's own e-invoice duty as a B2B seller, and any role as intermediary |

## 4. Technical facts, for reference only (ADR-011: nothing is built)

- **SDK and environments:** OFFICIAL-CONFIRMED. The ETA publishes a production SDK ([sdk.invoicing.eta.gov.eg](https://sdk.invoicing.eta.gov.eg/)) and a pre-production SDK ([sdk.preprod.invoicing.eta.gov.eg](https://sdk.preprod.invoicing.eta.gov.eg/)), with Postman collections for both.
- **Access steps:** OFFICIAL-CONFIRMED, from the SDK start page:
  1. Digital taxpayer profile.
  2. Accept the taxpayer administrator invitation.
  3. Register the ERP or POS system.
  4. API client credentials.
  5. An e-seal certificate from an ITIDA-licensed provider.
- **E-invoice document states:** OFFICIAL-CONFIRMED. `submitted`, `valid`, `invalid`, `rejected`, `cancelled`. The issuer cancels and the receiver rejects, each within a window set per document type.
- **E-receipt rules:** OFFICIAL-CONFIRMED (receipt issuance FAQ). Submit within 24 hours of issue. Corrections within 96 hours with a reference, 72 without. Returns up to 540 days after the sale. No separate cancellation flow.
- **E-receipt signature:** OFFICIAL-UNCLEAR. The submit API names a CAdES-BES signature, while the FAQ says signature validation is "not deployed at this point".

## 5. Questions only a licensed Egyptian tax adviser can answer

1. Is a given clinic or doctor (sole practitioner or company) named in an e-receipt decision list, or in e-invoice decision 195/2021 (Medium Taxpayers Center and major liberal professions)? Does a voluntary registration create obligations early?
2. Does Art. 37 of Law 206/2020 require e-receipts for fully VAT-exempt activities (item 39), including for businesses that are not VAT-registered?
3. For insured patients: e-invoice to the insurer for its share and e-receipt to the patient for the rest? How does this interact with the 3% withholding under Decree 422/2021?
4. Do pharmacies (item 55), labs, radiology and dental follow the same treatment as clinics?
5. Is the EGP 150,000 identity threshold current, and how does it fit with patient confidentiality duties?
6. Is e-receipt signature validation active, and which certificate or e-seal must a clinic's POS or ERP use?
7. If a platform such as Kiorex issued documents on a provider's behalf (the API has an "on behalf of" intermediary option), would it need its own registration, and who would carry liability? Relevant only if the founder revisits ADR-011.
8. Kiorex's own duty: must Kiorex's commission and fee invoices to clinics (B2B) be e-invoices once Kiorex is registered? From which date?
9. What penalties apply, and which postponement routes exist, if a listed clinic is not ready?

## 6. Not read (could not fetch)

- The ETA doctors' guide PDF (over 10 MB)
- The e-receipt FAQ v24 (encrypted)
- The text of Law 206/2020
- The Arabic Official Gazette text of Law 67/2016
- The taxpayer lists attached to each decision
