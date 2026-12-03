# ShadowTools — PDF Platform Security

1. **Input Validation (`JobServiceImpl.java`, `validation.py`):**
   - Extension allowlist + Apache Tika MIME verification on backend; magic-byte sniffing (`sniff()`) on Python worker.
   - Empty, malformed, oversized (> 15 MB free / 100 MB pro / 250 MB business), and over-page (> 50 free) files rejected cleanly.
2. **Engine Allowlist (`EngineRegistry.java`, `ClientManifestService.java`):**
   - Only compiled `EngineRegistry` codes (207) and build-time `client-manifest.json` codes (5) can execute; unknown codes return 422.
3. **HTML & SSRF Hardening:**
   - `HtmlSanitizerService` (jsoup `Safelist`) sanitizes admin content; `html-to-pdf` blocks remote URL fetching.
4. **True Redaction & Cryptographic Signature Verification:**
   - `redact-pdf`, `edit-pdf`, and `permanently-remove-sensitive-information` use PyMuPDF `apply_redactions()` to remove underlying text.
   - `verify-pdf-signature` (`forms_signatures.py`) uses `pyHanko` + `pyhanko-certvalidator` to perform PKCS#7 / CMS digest & signature integrity verification (`integrity_valid`), X.509 certificate expiration checks (`certificate_expired`), and CA trust-chain validation (`certificate_trusted`) against a configurable trust store (`PDF_TRUST_STORE_PEM` or `PDF_USE_SYSTEM_TRUST_STORE=true`), plus optional CRL/OCSP revocation checking (`PDF_ALLOW_REVOCATION_CHECK=true`). Integrity and trust are always reported separately; untrusted or unconfigured roots are never marked trusted.
5. **AI Privacy Gate (`AIService`):**
   - Enforces explicit `consent` and `allow_external` flags, input character caps, and daily cost limits; returns 503 when `AI_PROVIDER=disabled`.
6. **Capability-Token Downloads & Cleanup:**
   - Job downloads require SHA-256 matched capability tokens (`404` oracle-free) and worker temp directories are cleaned after every run.
