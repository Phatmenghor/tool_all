# Encoding & Decoding tools

Subcategory `encoding` under Developer Tools. Manifest: `docs/encoding-tools-manifest.json` (268 entries, 12 groups). 263 tools are implemented here; the 5 JWT-family entries are owned by JWT Tools (see below).

## Layout
- Engines: `shadowtools/frontend/src/tools/client/encoding/` (`core/` shared codecs, byte helpers, spec types, limits; `tools/` per family; `reference/` bilingual reference data; `index.ts` merges everything into `ENCODING_TOOLS` and `ENCODING_ENGINES`). Client category key: `encoding-tools` in `slugs.ts`.
- Every tool is one `EncTool`: Khmer name, EN/KH overview and "when to use", typed options (each with an EN/KH description), a basic and an advanced sample, honest limits, `run`.
- Engine errors are EN/KH pairs raised with `fail(code, [en, kh], vars)` (`core/errors.ts`).
- Docs: `src/tools/docs/encoding/` (group templates + per-tool data, outputs captured from the real engines by `scripts/capture-encoding-outputs.mjs`). A test re-runs every example and compares.
- Screens: `src/workspace/screens/encoding/`. Seed: `scripts/export-encoding-specs.mjs` writes `V62__encoding.sql` (file name must end with `__encoding.sql` for `SeededToolFamilies`). UI smoke script: `scripts/verify-encoding-ui.mjs` (not run by the author).

## Shared safety limits (`core/bytes.ts`)
2,000,000 input characters, 8 MiB pasted bytes, 16 MiB files, 32 MiB output, decompression ratio capped at 1000x, big-radix encodings (Base36/58/62) capped at 64 KiB. Nothing is uploaded.

## Decisions on existing tools
| Old slug | Decision |
|---|---|
| base64-encoder, base64-decoder | Kept as rows and working (dev engines); superseded by `base64-encoder-decoder`; placed in the Base group. |
| url-encoder, url-decoder | Kept and working; superseded by `url-encoder-decoder`. |
| base64-to-json, json-to-base64, json-to-url-parameters, url-parameters-to-json | Kept unchanged (JSON conversions, not plain encodings). |
| jwt-decoder, jwt-generator | Left to the JWT Tools agent. |
| number-base-converter, file-to-base64, image-to-base64, base64-to-image | Only dead code or catalog mentions existed (no database rows): created as normal new tools. `number-base-converter` dead code in `dev/net.ts` is not served by any category. |
| JWT Encoder / Decoder, JWT Header Decoder, JWT Payload Decoder, JWS Inspector, JWE Structure Inspector | Not built here (coordinator decision). The manifest marks them `"reuse": "jwt-tools"`; JWT Tools' migration (V64) must link them into group `api-network-and-protocol-encoding` of the `encoding` subcategory. |
| encoding-vs-encryption-vs-hashing, protocol-buffers-encoder-decoder | The same slugs appear in the Crypto and API tools manifests. V62 inserts with `NOT EXISTS`, so whichever migration runs first owns the row; the coordinator should decide the owner and link from the other. |

## Honest limits
- Zstandard: no encoder or decoder is bundled; the tool inspects frame and block headers, and compresses/decompresses only where `CompressionStream("zstd")` exists. Brotli: only where the browser provides it. Bzip2 and LZMA (`.lzma`, raw LZMA1): decode only. LZ4, Snappy, gzip, zlib, deflate: full.
- Legacy charset encoding tables are built lazily from the browser's own `TextDecoder`; Big5 HKSCS and Shift_JIS NEC/IBM extension codes decode but cannot be encoded (as in WHATWG). Node's EUC-KR lacks UHC syllables that browsers have.
- Unicode names/blocks come from a compact bundled table (not full UnicodeData); the confusables table is a curated subset (235 entries) plus NFKC.
- Detection and entropy results are heuristics and say so. Protobuf without a schema is heuristic; BSON Decimal128 is raw hex; MessagePack writes float64; PowerShell escapers are verified by golden strings only (no pwsh in CI).
- Khmer text is hand-authored and not reviewed by a native speaker.
