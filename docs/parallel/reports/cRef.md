# cRef report (inventory pairing and crypto reference Khmer)

## 1. Datagen product/category pairing
- Pairing of product name and category already existed (pairInventoryFields). Extended it in core/banks.ts and core/fields.ts:
  - 5 products that had no Khmer name now have one (Monitor, Office Chair, Wall Clock, Tote Bag, Face Mask).
  - New INVENTORY_CATEGORY_FACTS table: per category a USD price range and a list of plausible brands.
  - Paired brand and price (and inventory unitCost, now `price` instead of `price(1;200)`) come from the product's category.
- Slugs affected: inventory-data-generator, product-data-generator, product-catalog-generator (all use pairInventoryFields).
- Not changed: product-category-generator (category only), order/cart generators (items have description + sku, no category field, so no mismatch possible).
- Test: new case in datagen/__tests__/data-coherence.test.ts with a hand-written product-to-category, brand and price table, three seeds x 200 rows, all 25 products must appear.
- Regenerated src/tools/docs/datagen/expected-outputs.json with scripts/capture-data-generators-outputs.mjs.
- Results: vitest src/tools/client/datagen: 20 files, 937 tests passed.

## 2. Crypto reference tools, Khmer view
- Root cause: crypto/tools/reference.ts always returned summary + summaryKh, section + sectionKh, description + descriptionKh, and the page showed both.
- Fix: when document.documentElement.lang === "km" the tool returns only the Khmer summary, section and description (falls back to English only if an entry has no Khmer). English mode output is unchanged (bilingual keys kept).
- Fixed Khmer text lacking Khmer script: section titles for symmetric-encryption-reference (cipher), ecc-reference (curve), cryptographic-padding-reference (padding oracle), ssl-tls-cryptography-reference (TLS 1.3 suites); sha-reference digest sizes.
- Applies to all crypto reference slugs in REFERENCE_TOPICS (encryption, hashing, symmetric, asymmetric, aes, chacha20, hmac, bcrypt, scrypt, argon2, pbkdf2, digital-signature, key-exchange, encryption-modes, salt-pepper-iv-and-nonce, password-hashing, ssl-tls, sha, rsa, ecc, hkdf, otp-authentication, post-quantum, certificate-and-pki, cryptographic-padding, cryptography-best-practices, ...).
- New test crypto/__tests__/reference-khmer.test.ts (one case per topic plus the English-shape case): Khmer script present, English summary absent, no *Kh keys.
- Results: crypto/__tests__/reference-khmer.test.ts + a07-references.test.ts 59 passed; whole src/tools/client/crypto: 19 files, 487 tests passed.
- Regenerated src/tools/docs/crypto/expected-outputs.json with capture-crypto-outputs.mjs (diff may include other workers' pending crypto changes).

## Still English / not done
- Entry bodies of the crypto references keep technical Latin terms (algorithm names, hex, key sizes) by design. Some Khmer descriptions are shorter than the English ones (pre-existing content), not expanded.
- encoding/reference (character-encoding-reference etc.) already follows locale; its `notes` field (Entry.extra) is a single language and was not checked or changed.
- The report-label problem (English JSON keys such as "summary", "matches", "sections" rendered as headings in Khmer) is the shared renderer's job, not touched here.

## Recapture needed (no tool claimed verified)
Khmer phone/desktop for all crypto *-reference slugs listed above; also bcrypt-reference, argon2-reference, cryptography-best-practices. Datagen: inventory-data-generator, product-data-generator, product-catalog-generator (en + kh).
