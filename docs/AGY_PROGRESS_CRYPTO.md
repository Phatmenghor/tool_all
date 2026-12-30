# Encryption & Hashing (crypto) tools: progress notes

Brief: docs/CRYPTO_TOOLS_BRIEF.md. Manifest: docs/crypto-tools-manifest.json (299 tools, 15 groups). Seed: Flyway V63.

## Decisions
- Engines live in `learning-mode/frontend/src/tools/client/crypto/**` (category key `crypto-tools` in slugs.ts, engines `CRYPTO_ENGINES`).
- Dependencies added: @noble/ciphers, @noble/post-quantum, hash-wasm (md4/whirlpool/sm3/xxhash/crc), node-forge (DES, X.509, CSR, PKCS#12, PEM), jose, openpgp (lazy), egoroof-blowfish, twofish-ts, js-md2, fb-tiger-hash, sm-crypto (SM4).
- Existing slugs kept as-is (reused, regrouped): password-generator, jwt-generator, jwt-decoder, hash-generator, ssh-keypair-generator, totp-2fa-authenticator-helper.

## Done
See progress log (stale header fixed in session 2).

## Remaining
see 'Session 2 status' at the bottom of this file

## Progress log
- [done] core/{errors,bytes,spec}.ts; algos/{hash,tiger,checksum,cipher,modes,blocks,camellia,serpent}.ts with vector tests (hash.test, checksum.test, cipher.test: 29+18+20 pass). Vectors: all hash abc, RFC 4231 HMAC, CRC catalogue, FNV, murmur3, siphash, xxhash, AES ECB/CBC/CTR/GCM/CCM/SIV, ChaCha20(-Poly1305), Blowfish, Twofish, SM4, RC4, DES, 3DES(oracle), Camellia(RFC 3713 + OpenSSL), Serpent(libgcrypt), Fernet spec.
- [next] tools/* (spec maps per family), asym/sig/PQ/KDF/otp/pki engines, reference data, docs generator, screens, i18n parts, seed V63, scripts, md reports.
- [scope change from lead] JWT agent (V64) owns every jwt-*, jws-*, jwe-*, jwk*-*, jwks-* slug plus jwk-to-pem / pem-to-jwk: NOT built here; drop from V63 seed and link from the JWT subcategory (note in docs/CRYPTO_TOOLS.md). Kept here: hmac-secret-generator, rsa/ecc/ed25519/ed448 key pair generators (shared engines in crypto/algos/{keys,rsa}.ts for the JWT agent). Heavy commands use the lock: `while ! mkdir /private/tmp/claude-501/heavy.lock 2>/dev/null; do sleep 5; done; <cmd>; rmdir /private/tmp/claude-501/heavy.lock`.
- [done] tools/hash.ts (hash gens, HMAC/MAC, checksums, file tools), tools/symmetric.ts, algos/{der,keys}.ts.
- [done] algos/{rsa,asym,sign,otp}.ts, tools/{asymmetric,password,otp-pq}.ts (RSA, ECC/Ed/X keys, ECIES, ElGamal, DH (RFC 3526 primes derived from pi), DSA(educational), all signature tools, bcrypt/scrypt/argon2/pbkdf2/hkdf, OTP, ML-KEM/ML-DSA/SLH-DSA). Tests: keys, asym, otp-pq pass.
- [remaining engines] tools/keygen (22, minus jwt-secret-generator), tools/certs (29: forge x509/csr/pkcs12; JKS honest limit), tools/token (5 non-JWT inspectors), tools/fileenc (14, PGP via openpgp), tools/analysis (20), reference (28), tools/index.ts (CRYPTO_TOOLS map + CRYPTO_ENGINES).
- [remaining wiring] slugs.ts "crypto-tools", client/index.ts, sensitive.ts, screens/crypto, docs/crypto (EN+KH 14 sections, expected-outputs), i18n parts crypto-tools.{en,kh}.json (errors/notices), scripts export-crypto-specs/capture, V63 seed + CryptoSeedApiTest, CRYPTO_TOOLS.md, CRYPTO_VERIFICATION.md, gates.

## Session 2 status (AGY resumed; reconciled with disk)
- On disk already: all engine families (tools/{hash,symmetric,asymmetric,password,otp-pq,keygen,certs,token,fileenc,analysis,reference}.ts, algos/pki.ts, reference/*), crypto/index.ts (CRYPTO_TOOLS/CRYPTO_ENGINES, LINKED_SLUGS), samples/{build.ts,fixtures.json,samples.json}, docs/crypto/{example-output.ts,expected-outputs.json}, scripts/{capture-crypto-outputs,load-crypto-ts,make-crypto-fixtures}.mjs, tests __tests__/{asym,certs,checksum,cipher,coverage,fileenc,hash,keys,otp-pq}.test.ts.
- NOT yet on disk: slugs.ts key, client/index.ts wiring, sensitive.ts, docs generator (tools/docs/crypto/index.ts+templates+meta, per-tool nameKh/desc EN+KH), screens/crypto, i18n parts, registry wiring, export-crypto-specs.mjs + V63, CryptoSeedApiTest, verify-crypto-ui.mjs, md reports, gates.

## Windows continuation
- Adjusted manifest: 298 entries, 15 groups. Registered 271 new client routes; 5 Crypto-owned routes already delegate via JWT. 22 entries use other owners. Added sensitive handling, screens, error translations and both client manifests.
- Added verifier cost bounds, algorithm checks, a batch file-size limit, OTP secret validation and the security-tools page tracking opt-out. i18n gate passed with 4508 keys. Static reconciliation found 34 missing sample pairs. Typecheck reached known missing dependency and baseline errors.
- Seed exporter generated V63 from the bilingual catalog and manifest, including 276 owned tools and all 15 groups. Cross-family entries use canonical slugs. A repeatable sibling-link migration resolves links whose targets are created in V64. Seed and regression gates are running offline.
- Documentation registered for 276 owned engines. Static checks loaded all guides, verified their field counts and related-tool targets, checked 828 bilingual overview/purpose/when-to-use pairs, and parsed 518 recorded examples (259 tools). The 17 remaining tools have no recorded example pair; the per-tool inventory flags those rows.
