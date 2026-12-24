# UUID & ID Generators

UUID & ID Generators (`uuid-id-generators`) is a new subcategory under Developer Tools (`developer-tools`). The 280-entry [manifest](uuid-tools-manifest.json) defines 12 groups, ordering, names, and reused existing tools covering RFC 9562 UUIDs (v1–v8, nil, max), distributed IDs, random IDs, business/sequential IDs, dialect-specific database IDs, standard/barcode check digits, bulk processing/export, code generators, and bilingual offline references.

## Existing tool review & ownership decisions

Before creating new tool rows, every existing ID/generator tool in the repository and sibling manifests (Encoding V62, Crypto V63, JWT V64, SQL V61, Color V68, API V69) was reviewed:

| Existing tool | Previous placement | Decision | Reason |
| --- | --- | --- | --- |
| `uuid-generator` | `developer-tools / other-dev-tools` (moved to `uuid-id-generators` by `V67__remove_other_dev_tools.sql`) | Keep slug and URL `/uuid-generator`; upgrade implementation in `src/tools/client/dev/security.ts` to delegate directly to the new RFC 9562 core (`src/tools/client/uuid/core/uuid.ts`) | Preserves bookmarks, usage logs, and existing dev golden tests while removing duplicated UUID generation code and switching v1/v7 to `crypto.getRandomValues`. |
| `ulid-generator` (old dead code in `dev/security.ts`) | Never existed as a DB row; only present as unused code in `dev/security.ts` | Removed dead implementation from `dev/security.ts`; seeded cleanly under `uuid-distributed-id-generators` in `V65` | Eliminates duplicate/dead code; the new ULID engine implements full spec-compliant Crockford Base32 and monotonic mode. |
| `sql-uuid-generator` | `developer-tools / sql-tools` (V61) | Keep owned by `sql-tools`; link into `uuid-database-id-tools` via `tool_category_links` in `V65` | Single tool definition shared across both subcategories with no duplication. |
| `password-generator` | `developer-tools / security-tools` (owned by Crypto V63) | Keep owned by `security-tools`; link into `uuid-random-id-generators` via `tool_category_links` in `V65` | Password/secret generation belongs to Encryption & Hashing; linking keeps it discoverable without duplicating engines. |
| `sql-random-data-generator` | `developer-tools / sql-tools` (V61) | Leave in `sql-tools` (not linked) | Generates multi-column SQL test data rows rather than standalone identifiers. |
| Base64 / Base64URL / Base58 / Base62 codecs | Owned by Encoding (`src/tools/client/encoding/core/base-codecs.ts`) | Imported directly by `uuid-to-base64`, `base64-to-uuid`, `uuid-to-base64url`, `base64url-to-uuid`, `uuid-to-base58`, `base58-to-uuid`, `uuid-to-base62`, `base62-to-uuid` | Zero codec duplication; UUID byte-order and 16-byte validation wrap the shared Encoding codecs. |
| SQL dialect quoting (`quoteIdent`, `quoteLiteral`, `quoteQualified`) | Owned by SQL Tools (`src/tools/client/sql/core/dialects.ts`) | Imported directly by all Database ID tools (`src/tools/client/uuid/tools/database-*.ts`) | Zero dialect duplication; PostgreSQL, MySQL, MariaDB, Oracle, SQL Server, SQLite, and Standard SQL share one quoting layer. |

### Group slug collision handling

`tool_categories.slug` is globally unique across all levels. Every group slug in `V65__uuid_id_generators.sql` uses `dbGroupSlug(slug)`, prefixing `uuid-` on every group that does not already start with `uuid-` (e.g., `uuid-distributed-id-generators`, `uuid-database-id-tools`, `uuid-learning-and-references`).

## Specifications implemented

- **RFC 9562 UUIDs**: v1 (60-bit Gregorian timestamp + 14-bit clock sequence + random multicast node per section 6.10, never reading a real MAC address), v3 (MD5), v4 (122 CSPRNG bits), v5 (SHA-1), v6 (reordered Gregorian timestamp), v7 (48-bit Unix ms + monotonic 12-bit counter + 62 random bits per section 6.2 method 1), v8 (122 custom bits), Nil (`00000000-0000-0000-0000-000000000000`), Max (`ffffffff-ffff-ffff-ffff-ffffffffffff`). Verified against RFC 9562 Appendix A.1, A.2, A.3, A.4, A.6 and B.1 vectors.
- **Distributed IDs**: ULID (including monotonic mode and overflow guard), Nano ID (unbiased rejection sampling), Snowflake (Twitter, Discord, Instagram and custom bit layouts), Sonyflake (10 ms units, 39/8/16 layout), KSUID (27-char Base62, epoch 1400000000), CUID & CUID2, XID (20-char Base32hex), TypeID (prefix rules + 26-char Crockford Base32 UUIDv7), TSID (13-char Crockford Base32), Flake 128-bit, MongoDB ObjectId (24-char hex), Firebase Push ID (72-bit monotonic random), Hashids, and Sqids.
- **Standard & check-digit algorithms**: GS1 (EAN-8, EAN-13, UPC-A, UPC-E, GTIN-8/12/13/14, SSCC-18), ISBN-10, ISBN-13, ISBN-10 -> ISBN-13 conversion, ISSN, Luhn, Verhoeff, Damm, Modulo 10, Modulo 11, and custom weighted modulus check digits.
- **Randomness & caps**: All random values use `crypto.getRandomValues` via `core/env.ts` (never `Math.random`) with unbiased rejection sampling. Bulk generation is hard-capped at `100,000` items and `5,000,000` characters per run, chunked via `generateChunked` so the browser tab stays responsive.

## Architecture, UI honesty & security

- **Deterministic docs/tests**: `core/env.ts` injects a fixed clock (`2026-01-01T00:00:00.000Z`) and deterministic PRNG only inside `withDeterministicEnv` for tests and documentation example capture (`expected-outputs.json`); live browser execution always uses `Date.now()` and `crypto.getRandomValues`.
- **No false uniqueness or registration claims**:
  - UI notices (`src/workspace/screens/uuid/notices.tsx`) and per-tool docs (`limit` / `security` / `limitations`) explicitly state:
    1. Generated EAN, UPC, ISBN, ISSN, GTIN, and SSCC values are **syntactically valid test numbers only**, not officially assigned or registered numbers.
    2. Browser-generated business/sequential numbers (invoices, orders, tickets, SKUs, etc.) are **not coordinated across users, tabs, or servers** and are never guaranteed unique.
    3. Random IDs are **probabilistically unique, never guaranteed unique**, and collision calculators report exact birthday-approximation assumptions.
- **Sensitive tool handling**: `hashids-encoder-decoder` (user salt), `session-id-generator`, and `cryptographically-secure-id-generator` are marked sensitive in `src/workspace/lib/sensitive.ts` (and `salt` is treated as a sensitive field) so values are never stored in browser history or share links. Ordinary non-secret ID tools keep normal history.
- **Injection-safe generators**: Code generators (`tools/code-*.ts`) validate and escape identifiers and string literals per target language; SQL generators quote every identifier through `src/tools/client/sql/core/dialects.ts`; CSV/Excel exports escape spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).

## Honest limits per tool family

| Family | Tools | Honest limitations |
| --- | ---: | --- |
| UUID Generators | 17 | No real MAC address is read for v1/v6 (random multicast node used per RFC 9562 §6.10). Monotonic v7/sequential ordering applies only within a single run. Bulk cap is 100,000 items/run. |
| UUID Validation & Analysis | 15 | Syntactic/bit inspection only; an embedded timestamp or version is a claim in the bytes, not cryptographic proof of origin. Benchmark timings reflect only the current browser tab. |
| UUID Conversion | 28 | Encodings (Base64/Base58/Base62) add no secrecy. Byte-order conversions (RFC 9562 big-endian vs Microsoft mixed-endian vs MySQL `UUID_TO_BIN(..., 1)`) must match the target database/driver. |
| Distributed ID Generators | 21 | Browser-generated Snowflake/Sonyflake/TSID/Flake node IDs are not coordinated with production servers. `sqids-encoder-decoder` uses a compact 20-word blocklist rather than the upstream library's full multi-hundred-word blocklist, so outputs may differ when a blocked word appears. |
| Distributed ID Validation & Analysis | 25 | Format detection reports all matching formats (ambiguous numeric IDs like Snowflake vs Sonyflake are flagged as ambiguous). Collision/capacity calculators assume ideal uniform randomness and synchronised clocks. |
| Random ID Generators | 24 | Randomness relies on OS/browser CSPRNG health. `regex-based-id-generator` supports a bounded, ReDoS-safe regex subset (character classes, bounded quantifiers, alternation, literals) and explicitly rejects unbounded/backreference/lookaround constructs. |
| Sequential & Business ID Generators | 33 | Local browser candidates only; uncoordinated across sessions/users. Dates before 1970-01-01 are rejected. Session IDs created in a browser page must never be deployed as production secrets. |
| Database ID Tools | 21 | Emits dialect-correct DDL/DML templates without connecting to a live database. Only SQLite DDL is executable in-repo; PostgreSQL, MySQL, MariaDB, Oracle, SQL Server, MongoDB, and Redis outputs are not executed against live servers during build tests. |
| Barcode & Standard Identifiers | 20 | Check digits verify syntax and catch common transcription errors only; generated numbers are test numbers and are never registered with GS1, ISBN agencies, or the ISSN network. |
| Bulk Generation & Processing | 26 | Hard-capped at 100,000 lines, 4,096 characters per line, and 5,000,000 characters total input/output. Deduplication and collision analysis inspect only the pasted list. |
| Programming & Integration | 21 | Code templates target current LTS releases (Java 17+, Node 18+, Python 3.9+, .NET 8, Go 1.21+, Rust, PHP 8, Ruby 3, Swift 5, Dart 3). Only JS/TS/Python/Java syntax/compile checks run natively where installed; C#, Kotlin, Go, Rust, PHP, Ruby, Swift, Dart, Spring/Hibernate, and Next.js templates are verified by unit/injection tests and spec review rather than full project builds. |
| Learning & References | 29 | Offline bilingual summaries of public specifications; linked primary RFCs and vendor documentation remain authoritative. |

## Dependencies

No new npm or Maven packages were added for UUID & ID Generators. Existing in-repo packages (`@noble/hashes` for MD5/SHA-1/SHA-256, `exceljs` for `id-list-to-excel`, and shared Encoding/SQL cores) are reused.
