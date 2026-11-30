# Manual: patients

Pre-release. Features marked launch-locked are off until the founder switches them on. Written for patient-facing support staff and for the future help centre; screens from `kiorex-platform/apps/web` routes and the Lab public pages.

## Booking and orders (Kiorex app)
- **Lab** (`/lab`): choose tests and a lab, book and pay. If your doctor issued an electronic order, you book exactly the ordered tests at the lab you choose; the lab checks the order and refuses it if it is cancelled, replaced, expired or already used, and your payment is refunded. Orders you are owed are under `/lab/orders`; a claim code can attach an order given to you outside the app.
- **Compare labs** (`/lab/compare`, launch-locked): price, turnaround, accreditation shown only when the platform has verified it. Ranking never uses commission. Ratings are not available yet.
- A lab may also have its own booking page (`/s/<lab name>`). A request there is confirmed by the lab before it becomes an order.

## Getting your report
- Open the secure link the lab sends (`/r/<token>`), request the one-time code, enter it, then download. Nothing clinical is shown before the code.
- You choose where results go; the lab releases only to channels you consented to.

## Checking a report is genuine
Scan the QR code or type the verification code at the lab's verify page. You see: valid, replaced by a newer version, withdrawn, or integrity failed, plus the lab name and signing time. You may drop your PDF on the page: it is checked **in your browser** and never uploaded. A match means the platform recorded this exact document. **It is not a legal signature**, and it does not say the result is clinically right. A withdrawn report must not be relied on: ask the lab.

## Diagnostic Wallet (`/wallet`, launch-locked)
- Your released results with value, unit, reference range, method and performing lab, and a link back to verification.
- **Trends** appear only for like-with-like results (same method and unit family). Otherwise results are shown side by side.
- **Share** with a doctor by a time-limited link (revocable); give **family or caregiver** access (revocable).
- **Upload** an outside report: it is always labelled **unverified**; automatic reading (OCR) is not available and would never count as proof.
- If a lab withdraws a report, its values show as withdrawn.

## Privacy points
Values reach your wallet only with your recorded consent. Kiorex does not send your Kiorex identity to a clinic with lab events. You can withdraw access at any time.

## Not available yet
Verified patient ratings, insurance eligibility, WhatsApp ordering, home-collection tracking in the wallet app (from the docs; the mobile lab screen exists, its home-collection steps were not checked), Arabic reviewed by a native speaker.
