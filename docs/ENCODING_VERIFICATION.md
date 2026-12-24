# Encoding & Decoding: verification

Run on the author's machine (Node 26, vitest 4, one process at a time).

| Check | Result |
|---|---|
| Engine tests (`src/tools/client/encoding/__tests__`): base-url-html-text 55, numbers 75, files-compress 120, analysis 58, reference 37, unicode 39, protocol 22, strings 18, docs 4 | about 428 tests, all passing |
| Docs: 263 docs, EN+KH complete, every basic and advanced example output equals the live engine output; overview and when-to-use unique per tool | passing (docs.test.ts) |
| Golden vectors | RFC 4648 (Base16/32/32hex/64), RFC 9285 (Base45), Z85 spec vector, Base58Check address, Ascii85, basE91, RFC 3492 Punycode, RFC 8949 appendix A, MessagePack spec, protobuf docs; real `xxd`, `hexdump -C`, `uuencode`, `gzip`, `bzip2`, `xz`, `lz4`, `zstd`, `brotli`, python3, `/bin/sh` used as oracles where present |
| Hostile input | oversize, lone surrogates, NUL, invalid UTF-8, decompression bombs, truncated and bit-flipped streams, 300k digit numbers, shell injection corpus through real `/bin/sh` |
| Bugs found by the final pass | JSON strict unescape rejected escaped quotes; MessagePack wrote float64 little-endian; fixed with tests |
| `npx tsc --noEmit`, `eslint src`, `prettier --check` | clean for all encoding files; the repo-wide commands still report errors in other agents' in-progress colour, uuid and jwt files |
| `npm run i18n:check` | passes |
| Full `npx vitest run --maxWorkers=2` | 4458 passed, 15 failed; all 15 are in colour, uuid, jwt-decoder/generator and calc-units-color-qr areas owned by other agents |
| Backend `EncodingSeedApiTest`, `XmlSeedApiTest`, `YamlSeedApiTest`, `SqlSeedApiTest`, `CategorySecurityApiTest`, `CategoryHierarchyApiTest` | passing |
| Backend `CategoryApiTest` | two stale count tests remain: developer-tools list is 1 short (same off-by-one exists without V62: other families' migrations) and the implemented-tools total is 3 short because the 3 JWT slugs counted as "linked" are not yet linked by V64 |
| `PdfPlatformSecurityTest` | subcategory count fixed (Encoding pre-existed like SQL); page loop in CategoryApiTest raised to 30 pages because the catalog now exceeds 1000 tools |

## Not verified
- `scripts/verify-encoding-ui.mjs` browser run (coordinator runs it).
- Brotli and Zstandard in real browsers (feature detected; tested in Node 26 only).
- Khmer wording by a native speaker; hand-written reference tables (RFC claims, algorithm tables) rely on the authors' knowledge of the standards.
- V62 numbering: the repo already contains V66 and V67; Flyway needs `outOfOrder` or a renumber if the target database is already past V62.
