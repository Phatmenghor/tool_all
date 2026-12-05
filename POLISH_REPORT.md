# Shadow Tools - Production-Hardening and Polish Report

Date: 2026-12-05. Scope: 5 audit items. Counts unchanged: 38 categories / 957 READY tools / 956 worker engines. Flyway V1-V27 untouched. No commits made.

## Fixes

### 1. GIF background remover int16 overflow
- File: `shadowtools-worker/app/tools/gif_tools.py` (~line 479).
- Cause: `255**2 = 65025` overflowed `int16` into negatives, so `sqrt` gave NaN and a `RuntimeWarning`.
- Fix: frame array and key are cast to `np.int32` before squaring.
- Regression test `test_gif_background_remover_no_int16_overflow` in `tests/test_all_gif_engines.py`: `#FFFFFF` key vs `#000000` pixels (and the reverse) with RuntimeWarning turned into an error, plus an exact mask check (half white / half black, key white: left half transparent, right half opaque, removedPercent 50.0).
- Verified the test FAILS on the old code (`RuntimeWarning: invalid value encountered in sqrt`) and PASSES on the new code.

### 2. Redis cache "Cannot serialize"
- Root cause: `redisCacheManagerBuilderCustomizer` had `@ConditionalOnBean(RedisConnectionFactory.class)`. On a user `@Configuration` this condition is evaluated before Boot's Redis auto-configuration registers the connection factory, so it was always false. The customizer never loaded, Boot used its default JDK serializer, which cannot write the non-Serializable records, so every `@Cacheable(sync = true)` call logged `Cannot serialize`. The Jackson configuration itself was fine.
- Fix in `RedisCacheConfig.java`: removed the condition (the customizer is only used when Boot builds a RedisCacheManager, so it is harmless otherwise); extracted `cacheMapper()` and `valueSerializer(...)` as package-visible methods; mapper now also ignores unknown properties.
- New `RedisCacheConfigTest` (no Spring context, fast): round trip of `List<CategorySummary>`, `ToolDetail` (with JsonNode fields), `List<ToolSummary>` and `Map<String,String>` through the exact serializers, plus a guard that the customizer has no `@ConditionalOnBean`.

### 3. CatalogSyncService startup time
- Preloads all tools (by code and slug), tool translations, category translations, and the tool ids that already have content sections and FAQs, once per run.
- Removes about 6,000 single-row SELECTs and merges. `save()` is called only for new rows (or when no transaction is active); for existing rows inside the sync transaction Hibernate writes only the changed columns.
- Keeps the old lookup rules (slug: not deleted, lowest sort order first; code: any), so database state and idempotency are the same.
- Also removed 15 duplicated javadoc lines.
- Not measured here (no Maven). The old ~34 s should be re-timed on your side.

### 4. Dockerfile and requirements
- Dockerfile: `fonts-khmeros` and `fontconfig` in the base image (Khmer PDFs, charts, SVG, SRT subtitles). New `ARG INSTALL_OCR=1` installs `ghostscript`, `tesseract-ocr`, `tesseract-ocr-eng`, `tesseract-ocr-khm`; set 0 for a slim image. Non-root `worker` user and read-only setup unchanged.
- requirements.txt additions:
  - `pdfplumber==0.11.11`, `pdfminer.six==20260107`, `pypdfium2==5.15.2`: pdfplumber was imported (`convert_extra.py`, `extract_compare_info_advanced.py`) but never pinned.
  - `ocrmypdf==17.15.0`, `pikepdf==10.18.4`, `img2pdf==0.6.3`, `fpdf2==2.9.0`, `rich==15.0.0`, `uharfbuzz==0.57.0`: `ocr.py` runs `python -m ocrmypdf`.
- Not added (not imported anywhere): `pytesseract`, `pdf2image`, `EbookLib`, `Markdown`.
- New `tests/test_requirements_audit.py` fails if any third-party import under `app/` is not pinned.
- Side finding: installing pdfplumber fixed `test_pdf_to_csv_and_extract_tables`, which I had earlier put down to missing Ghostscript/OCR.

## Test results
| Check | Result |
|---|---|
| test_all_gif_engines.py + test_requirements_audit.py | 36 passed |
| earlier run: gif + audit + test_api_security.py | 46 passed |
| test_all_pdf_engines.py | 8 passed, 3 failed (convert_pdf_formats, ocr_engine, khmer_ocr; need Ghostscript/Tesseract, absent in this sandbox) |
| Java brace/paren balance (CatalogSyncService, RedisCacheConfig, RedisCacheConfigTest) | balanced |
| Frontend tsc / vitest / i18n:check | not run, frontend untouched |
| Java compile and Spring tests | NOT run (Maven/javac unavailable). Please run `mvn test` |

## Files changed
- shadowtools-backend/src/main/java/com/shadowtools/config/RedisCacheConfig.java
- shadowtools-backend/src/main/java/com/shadowtools/features/catalog/service/CatalogSyncService.java
- shadowtools-backend/src/test/java/com/shadowtools/config/RedisCacheConfigTest.java (new)
- shadowtools-worker/app/tools/gif_tools.py
- shadowtools-worker/tests/test_all_gif_engines.py
- shadowtools-worker/tests/test_requirements_audit.py (new)
- shadowtools-worker/Dockerfile
- shadowtools-worker/requirements.txt
