# Arabic PDF font (founder 8 Dec 2026)

**Choice:** **Noto Naskh Arabic** Regular (SIL Open Font Licence — open source, high quality for Arabic shaping).

**Why:** Already used / referenced in Kiorex finance PDF fixtures and Radiology Arabic PDF notes; no commercial licence; OFL allows embedding in sealed PDFs.

**Host wiring (per product architecture):**

| Product | Env | Typical deploy path |
|---|---|---|
| Radiology | `RM_PDF_FONT_PATH` | `/usr/share/fonts/truetype/noto/NotoNaskhArabic-Regular.ttf` (or image `/app/assets/fonts/...`) |
| Dental | `KD_PDF_FONT_PATH` | same pattern |
| Shared / other | `_PDF_FONT_PATH` or product-specific | vendor the TTF into the image and point the env at it |

Do **not** invent a licence purchase. Bundle the OFL TTF in the container image (or mount from a retained asset path). Redeploy after the env is set so Arabic sealed PDFs stop returning `PDF_FONT_REQUIRED`.

**Status:** Decision recorded. Host env on kx-test / live still needs the file path set in secrets/config (ops step).
