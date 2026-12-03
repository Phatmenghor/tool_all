# ShadowTools — PDF Platform Roadmap

## Completed
- 15 PDF categories (EN + KH) promoted to top-level catalog (0 non-PDF active records).
- 182 server-side Python PDF engines implemented & verified live (`182/182` jobs + output inspection).
- 5 client-side PDF tools implemented & verified in browser (`5/5`).
- Full EN/KH localization across backend catalog APIs (`14/14` active categories, `187/187` READY tools) and frontend (`115` i18n keys, `NEXT_LOCALE` `Accept-Language` sync).
- Khmer OCR (`tesseract-lang` `khm`) installed & verified with real Khmer scanned PDF.
- PKCS#7 / CMS & X.509 digital signature verification (`pyHanko` + `pyhanko-certvalidator`) implemented & tested across valid, untrusted, expired, unsigned, and tampered cases.
- 25 AI PDF engines implemented behind configurable `AIService` (kept `ENGINE_UNAVAILABLE` while no AI provider credentials are configured).

## Next Steps (When Ready)
1. Configure `AI_PROVIDER=ollama` (`OLLAMA_BASE_URL`, `OLLAMA_MODEL`) or `AI_PROVIDER=openai_compatible` (`OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`) in worker env and flip the 25 AI tools to `READY` after live provider verification.
2. Configure `PDF_TRUST_STORE_PEM` (or `PDF_USE_SYSTEM_TRUST_STORE=true`) and `PDF_ALLOW_REVOCATION_CHECK=true` in production if CA trust-chain & OCSP/CRL revocation checking is desired.
3. Resume other tool categories only after final sign-off on the PDF platform.
