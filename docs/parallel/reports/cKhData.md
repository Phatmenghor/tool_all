# cKhData report (Khmer-mode output, datagen V027-V036 and crypto V053-V057)

No tool is claimed verified; all items below need recapture/visual review.

## Fixed
- Crypto: new `crypto/core/kh-prose.ts` (one table of ~190 English notes, warnings, verdicts, glossary terms and a few regex rules such as "valid for another Nm") applied once in `crypto/index.ts` to every engine result (plain reports, TextOut meta and FileOut summary). Only whole strings found in the table are replaced; algorithm names, keys, hex, digests and user data are untouched. English output is unchanged. Covers about 150 crypto slugs (weak/legacy algorithm warnings on all hash/cipher tools, key/cert/keystore/token/OTP/PQ notes, comparison tables, analyzers, encryption-file notes, reference glossary terms).
- Datagen: the 20 Learning/Reference tools (synthetic-data-reference ... data-generation-best-practices) printed English in Khmer mode because `language` defaulted to "en". Default is now "auto" (follows the page language); explicit en/kh still wins. Option doc updated.
- Tests: `crypto/__tests__/kh-prose.test.ts` (Khmer in km, English unchanged, digest preserved, unknown/user strings pass through); `datagen/__tests__/data-coherence.test.ts` new case for reference language auto/en/kh.
- Audited (scratch tests, deleted): ran every crypto sample under km and listed English prose; remaining hits are only user data (plaintext sample), certificate DNs, standard names and PEM labels. Datagen km sample audit: all reference tools were the only ones with zero Khmer in output.

## Already fixed before (verified present, not redone)
Student/customer/patient mixed labels in option-docs, country/city/phone coherence, bank-statement refunds, 204/3xx bodies, date-sequence clamp, product/category coherence.

## Remaining / not mine
- Raw Markdown shown for reference results, Input/Result toggle highlight, phone form hiding Fields/Format/Options, clipped description text, "Enter from/Enter to" placeholders: shared workspace/result-pane UI, not datagen/crypto files.
- V053 rows (unicode-*, url-encoding-* cropped columns) are encoding tools outside my ownership.
- `scripts/export-data-generators-specs.mjs` also writes Flyway V70; not re-run because the `language` default change would alter an existing migration (lead decides; no test compares it).
- Per-row Khmer words inside generated crypto tables beyond the exact-string table are not translated (no known-answer for them).

## Tests run
vitest: all of `src/tools/client/crypto/__tests__` (21 files, 491 tests pass); datagen data-coherence, contract, option-docs, codex-gen-contracts, f009-known-answers (5 files, 85 tests pass).

## Slugs to recapture (km, result)
All 20 datagen reference slugs listed above (language auto), and crypto slugs with notes: all *-hash-generator / hmac-* (legacy/broken warning), aes-*/chacha20-*/des*/blowfish/twofish/camellia/serpent/sm4/rc4-*, rsa-*, ecc/ed25519/ed448/x25519/x448 key-pair, elgamal, ecies, hybrid-encryption, argon2*, hkdf, password-*, salt/pepper/nonce/iv generators, otp/pq tools (ml-kem/ml-dsa/slh-dsa), key/token/secret generators, ssh/gpg/public-key fingerprint, certificate/pkcs12/jks tools, oauth-token-inspector, openid-connect-id-token-inspector, text/json/xml/yaml-encryption, hash-*, encryption-*-benchmark/mode-comparison, cryptographic-*-analyzer, weak-algorithm-detector, padding-format-inspector, all *-reference crypto tools.
