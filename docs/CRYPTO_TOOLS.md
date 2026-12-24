# Encryption & Hashing tools

The manifest covers 299 entries across 15 groups: 277 Crypto-owned engines (including `hash-collision-demonstrator`, now wired) and 22 placements for tools owned elsewhere (`LINKED_SLUGS` in `src/tools/client/crypto/index.ts`).

Five of the 277 engines are built in the Crypto folder but routed by the JWT tool family: `hmac-secret-generator` and the RSA, ECC, Ed25519 and Ed448 key pair generators. They get no `crypto-tools` route, which leaves 272. The brief names the Crypto agent as their owner; the routing differs from that wording.

The existing Developer Tools subcategory retains its security-tools slug. Each owned engine receives its options from the browser workspace. Sensitive inputs include passwords, keys, salts, tokens and enrollment URIs. The sensitive-tool registry controls persistence and sharing. The implementation uses WebCrypto and the libraries declared by the frontend package.

## Formats and limits

- File checksum tools accept up to 20 files with a combined limit of 256 MiB. File envelope operations use a 256 MiB per-file guard. The browser also needs memory for the working copy.
- The SHT1 envelope stores an AES-GCM ciphertext with PBKDF2 parameters. XML and PDF envelope operations require this family to decrypt. JSON string-only mode keeps field names, numbers, booleans and nesting visible. OpenPGP tools use their own packet format.
- Certificate chain validation checks signatures and optionally dates. Supply trusted roots separately. Revocation, hostname verification and policy constraints require a separate validator. JKS supports the legacy Sun format.
- Token inspection can decode claims without validating a signature. The signature inspector can check HMAC with a supplied secret. Public-key token validation uses the JWT tools.
- Randomness analysis describes the supplied sample. A successful result cannot certify the generator. Benchmarks describe one browser and workload.
- Old algorithms and unauthenticated modes serve compatibility and education. Preserve keys, nonces, tags, associated data and mode settings needed by the selected scheme. Public examples and their keys are test data.

## Per-tool input constraints and examples

The table lists declared numeric bounds and file counts. Select fields and their complete value lists appear in the built-in guides. Snapshot counts describe stored examples, and execution results are in CRYPTO_VERIFICATION.md.

| Tool | Input constraints | Example pairs |
| --- | --- | --- |
| MD2 Hash Generator | broken construction | 1 |
| MD4 Hash Generator | broken construction | 1 |
| MD5 Hash Generator | broken construction | 1 |
| SHA-1 Hash Generator | legacy construction | 1 |
| SHA-224 Hash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| SHA-256 Hash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| SHA-384 Hash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| SHA-512 Hash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| SHA-512/224 Hash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| SHA-512/256 Hash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| SHA3-224 Hash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| SHA3-256 Hash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| SHA3-384 Hash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| SHA3-512 Hash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| SHAKE128 Hash Generator | outputLength 1–1024 | 1 |
| SHAKE256 Hash Generator | outputLength 1–1024 | 1 |
| Keccak-256 Hash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| Keccak-512 Hash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| BLAKE2b Hash Generator | outputLength 1–64 | 1 |
| BLAKE2s Hash Generator | outputLength 1–32 | 1 |
| BLAKE3 Hash Generator | outputLength 1–1024 | 1 |
| RIPEMD-160 Hash Generator | legacy construction | 1 |
| Whirlpool Hash Generator | legacy construction | 1 |
| SM3 Hash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| Tiger Hash Generator | legacy construction | 1 |
| Multi-Hash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| Hash Algorithm Comparison | inputEncoding accepts 4 listed value(s) | 1 |
| HMAC-MD5 Generator | broken construction | 1 |
| HMAC-SHA1 Generator | legacy construction | 1 |
| HMAC-SHA224 Generator | inputEncoding accepts 4 listed value(s) | 1 |
| HMAC-SHA256 Generator | inputEncoding accepts 4 listed value(s) | 1 |
| HMAC-SHA384 Generator | inputEncoding accepts 4 listed value(s) | 1 |
| HMAC-SHA512 Generator | inputEncoding accepts 4 listed value(s) | 1 |
| HMAC-SHA3 Generator | inputEncoding accepts 4 listed value(s) | 1 |
| HMAC Generator | inputEncoding accepts 4 listed value(s) | 1 |
| HMAC Validator | inputEncoding accepts 4 listed value(s) | 1 |
| AES-CMAC Generator | inputEncoding accepts 4 listed value(s) | 1 |
| AES-CMAC Validator | inputEncoding accepts 4 listed value(s) | 1 |
| Poly1305 Generator | inputEncoding accepts 4 listed value(s) | 1 |
| Poly1305 Validator | inputEncoding accepts 4 listed value(s) | 1 |
| Message Authentication Code Generator | outputLength 0–128 | 1 |
| Message Authentication Code Validator | outputLength 0–128 | 1 |
| AES Encryption / Decryption | tagLength 4–16 | 1 |
| AES-128 Encryption / Decryption | tagLength 4–16 | 1 |
| AES-192 Encryption / Decryption | tagLength 4–16 | 1 |
| AES-256 Encryption / Decryption | tagLength 4–16 | 1 |
| AES-GCM Encryption / Decryption | operation accepts 2 listed value(s) | 1 |
| AES-CBC Encryption / Decryption | legacy construction | 1 |
| AES-CTR Encryption / Decryption | legacy construction | 1 |
| AES-CCM Encryption / Decryption | tagLength 4–16 | 1 |
| AES-ECB Encryption / Decryption | broken construction | 1 |
| AES-SIV Encryption / Decryption | operation accepts 2 listed value(s) | 1 |
| ChaCha20 Encryption / Decryption | counter 0–4294967295 | 1 |
| ChaCha20-Poly1305 Encryption / Decryption | operation accepts 2 listed value(s) | 1 |
| XChaCha20-Poly1305 Encryption / Decryption | operation accepts 2 listed value(s) | 1 |
| DES Encryption / Decryption | broken construction | 1 |
| Triple DES Encryption / Decryption | legacy construction | 1 |
| Blowfish Encryption / Decryption | legacy construction | 1 |
| Twofish Encryption / Decryption | legacy construction | 1 |
| Camellia Encryption / Decryption | legacy construction | 1 |
| Serpent Encryption / Decryption | legacy construction | 1 |
| SM4 Encryption / Decryption | legacy construction | 1 |
| RC4 Encryption / Decryption | broken construction, drop 0–4096 | 1 |
| Fernet Encryption / Decryption | maxAgeSeconds 0–315360000 | 1 |
| Symmetric Encryption Algorithm Comparison | Optional fields: includeModes | 1 |
| RSA Encryption / Decryption | operation accepts 2 listed value(s) | 1 |
| RSA Key Pair Generator | bits accepts 3 listed value(s) | 1 |
| RSA Public Key Extractor | Required fields: privateKey | 1 |
| RSA Key Validator | Required fields: key | 1 |
| RSA-OAEP Encryption / Decryption | operation accepts 2 listed value(s) | 1 |
| RSA PKCS#1 v1.5 Encryption / Decryption | legacy construction | 1 |
| ECC Key Pair Generator | curve accepts 4 listed value(s) | 1 |
| ECC Key Validator | Required fields: key | 1 |
| ECIES Encryption / Decryption | operation accepts 2 listed value(s) | 1 |
| ElGamal Encryption / Decryption | educational construction | 1 |
| Ed25519 Key Pair Generator | curve accepts 1 listed value(s) | 1 |
| Ed448 Key Pair Generator | curve accepts 1 listed value(s) | 1 |
| X25519 Key Pair Generator | curve accepts 1 listed value(s) | 1 |
| X448 Key Pair Generator | curve accepts 1 listed value(s) | 1 |
| Diffie-Hellman Key Exchange | groupBits accepts 3 listed value(s) | 1 |
| ECDH Key Exchange | curve accepts 6 listed value(s) | 1 |
| Hybrid Encryption / Decryption | operation accepts 2 listed value(s) | 1 |
| Asymmetric Encryption Algorithm Comparison | No configurable fields | 1 |
| BCrypt Hash Generator | cost 4–15 | 1 |
| BCrypt Hash Validator | Required fields: password, hash | 1 |
| SCrypt Hash Generator | costLog2 4–18, blockSize 1–32, parallelism 1–16, hashLength 16–128 | 1 |
| SCrypt Hash Validator | Required fields: password, hash | 1 |
| Argon2i Hash Generator | memoryKiB 8–262144, iterations 1–20, parallelism 1–16, hashLength 4–128 | 1 |
| Argon2d Hash Generator | memoryKiB 8–262144, iterations 1–20, parallelism 1–16, hashLength 4–128 | 1 |
| Argon2id Hash Generator | memoryKiB 8–262144, iterations 1–20, parallelism 1–16, hashLength 4–128 | 1 |
| Argon2 Hash Validator | Required fields: password, hash | 1 |
| PBKDF2 Key Derivation | iterations 1–10000000, keyLength 1–1024 | 1 |
| HKDF Key Derivation | keyLength 1–1024 | 1 |
| Scrypt Key Derivation | costLog2 4–18, blockSize 1–32, parallelism 1–16, keyLength 1–128 | 1 |
| Argon2 Key Derivation | memoryKiB 8–262144, iterations 1–20, parallelism 1–16, hashLength 4–128 | 1 |
| Password Hash Generator | algorithm accepts 5 listed value(s) | 1 |
| Password Hash Validator | Required fields: password, hash | 1 |
| Password Hash Format Detector | Required fields: hash | 1 |
| Password Hash Parameter Analyzer | Required fields: hash | 1 |
| Password Hashing Algorithm Comparison | No configurable fields | 1 |
| Salt Generator | bytes 8–1024, count 1–50 | 1 |
| Pepper Generator | bytes 16–1024 | 1 |
| RSA Signature Generator | inputEncoding accepts 4 listed value(s) | 1 |
| RSA Signature Validator | inputEncoding accepts 4 listed value(s) | 1 |
| RSA-PSS Signature Generator | saltLength 0–512 | 1 |
| RSA-PSS Signature Validator | saltLength 0–512 | 1 |
| ECDSA Signature Generator | inputEncoding accepts 4 listed value(s) | 1 |
| ECDSA Signature Validator | inputEncoding accepts 4 listed value(s) | 1 |
| Ed25519 Signature Generator | inputEncoding accepts 4 listed value(s) | 1 |
| Ed25519 Signature Validator | inputEncoding accepts 4 listed value(s) | 1 |
| Ed448 Signature Generator | inputEncoding accepts 4 listed value(s) | 1 |
| Ed448 Signature Validator | inputEncoding accepts 4 listed value(s) | 1 |
| DSA Signature Generator | inputEncoding accepts 4 listed value(s) | 1 |
| DSA Signature Validator | inputEncoding accepts 4 listed value(s) | 1 |
| Digital Signature Generator | saltLength 0–512 | 1 |
| Digital Signature Validator | saltLength 0–512 | 1 |
| File Signature Generator | 1–1 file(s), saltLength 0–512 | 1 |
| File Signature Validator | 1–1 file(s), saltLength 0–512 | 1 |
| Message Signature Generator | saltLength 0–512 | 1 |
| Message Signature Validator | saltLength 0–512 | 1 |
| Signature Format Converter | curveBytes 28–66 | 1 |
| CRC8 Calculator | inputEncoding accepts 4 listed value(s) | 1 |
| CRC16 Calculator | inputEncoding accepts 4 listed value(s) | 1 |
| CRC32 Calculator | inputEncoding accepts 4 listed value(s) | 1 |
| CRC32C Calculator | inputEncoding accepts 4 listed value(s) | 1 |
| CRC64 Calculator | inputEncoding accepts 4 listed value(s) | 1 |
| Adler-32 Calculator | inputEncoding accepts 4 listed value(s) | 1 |
| Fletcher Checksum Calculator | inputEncoding accepts 4 listed value(s) | 1 |
| FNV-1 Hash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| FNV-1a Hash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| MurmurHash Generator | seed 0–4294967295 | 1 |
| xxHash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| XXH3 Hash Generator | inputEncoding accepts 4 listed value(s) | 1 |
| SipHash Generator | compressionRounds 1–8, finalizationRounds 1–16 | 1 |
| File MD5 Calculator | 1–20 file(s) | 1 |
| File SHA-1 Calculator | 1–20 file(s) | 1 |
| File SHA-256 Calculator | 1–20 file(s) | 1 |
| File SHA-512 Calculator | 1–20 file(s) | 1 |
| File BLAKE3 Calculator | 1–20 file(s) | 1 |
| File Checksum Generator | 1–20 file(s) | 1 |
| File Checksum Validator | 1–20 file(s) | 1 |
| File Integrity Checker | 1–20 file(s) | 1 |
| File Hash Comparison | 2–20 file(s) | 1 |
| Multiple File Hash Calculator | 1–20 file(s) | 1 |
| Checksum Manifest Generator | 1–20 file(s) | 1 |
| Checksum Manifest Validator | 1–20 file(s) | 1 |
| Encryption Key Generator | keySize accepts 4 listed value(s) | 1 |
| AES Key Generator | count 1–20 | 1 |
| HMAC Secret Generator | hash accepts 4 listed value(s) | 1 |
| API Key Generator | bytes 16–64, count 1–20 | 1 |
| Secure Token Generator | bytes 16–128, count 1–50 | 1 |
| Secure Random String Generator | length 1–1024, count 1–50 | 1 |
| Secure Random Number Generator | min -2147483648–2147483647, max -2147483648–2147483647, count 1–1000 | 1 |
| Secure Random Bytes Generator | bytes 1–65536 | 1 |
| Passphrase Generator | words 3–16, count 1–20 | 1 |
| Initialization Vector Generator | count 1–50 | 1 |
| Nonce Generator | customBytes 4–64, count 1–50 | 1 |
| Session Secret Generator | bytes 32–128, count 1–50 | 1 |
| CSRF Token Generator | bytes 16–64, count 1–20 | 1 |
| Webhook Secret Generator | bytes 24–64 | 1 |
| SSH Key Pair Generator | type accepts 3 listed value(s) | 1 |
| GPG Key Pair Generator | expiresDays 0–3650 | 1 |
| Key Fingerprint Generator | hash accepts 3 listed value(s) | 1 |
| Public Key Fingerprint Generator | Required fields: publicKey | 1 |
| Recovery Code Generator | count 1–50, groups 1–4, groupLength 3–8 | 1 |
| Cryptographic Randomness Analyzer | inputEncoding accepts 3 listed value(s) | 1 |
| SSL Certificate Decoder | Required fields: input | 1 |
| X.509 Certificate Decoder | Required fields: input | 1 |
| X.509 Certificate Generator | validDays 1–3650 | 1 |
| Self-Signed Certificate Generator | validDays 1–3650 | 1 |
| Certificate Signing Request Generator | rsaBits accepts 3 listed value(s) | 1 |
| Certificate Signing Request Decoder | Required fields: input | 1 |
| Certificate Fingerprint Generator | hash accepts 3 listed value(s) | 1 |
| Certificate Chain Validator | Required fields: chain | 1 |
| Certificate Expiry Checker | warnDays 1–365 | 1 |
| Certificate and Private Key Matcher | Required fields: first, second | 1 |
| Public and Private Key Matcher | Required fields: first, second | 1 |
| PEM Key Viewer | Required fields: input | 1 |
| DER Key Viewer | inputEncoding accepts 2 listed value(s) | 1 |
| PKCS#1 Key Converter | direction accepts 2 listed value(s) | 1 |
| PKCS#8 Key Converter | direction accepts 2 listed value(s) | 1 |
| PKCS#12 Viewer | Required fields: input | 1 |
| PKCS#12 Generator | encryption accepts 2 listed value(s) | 1 |
| PKCS#12 to PEM Converter | Required fields: input | 1 |
| PEM to PKCS#12 Converter | encryption accepts 2 listed value(s) | 1 |
| JKS Keystore Viewer | Required fields: input | 1 |
| JKS Keystore Generator | Required fields: certificates, password | 1 |
| JKS to PKCS#12 Converter | Required fields: input, jksPassword, p12Password | 1 |
| PKCS#12 to JKS Converter | Required fields: input, p12Password, jksPassword | 1 |
| SSH Public Key Viewer | Required fields: key | 1 |
| SSH Key Format Converter | direction accepts 2 listed value(s) | 1 |
| Private Key Encryption / Decryption | operation accepts 2 listed value(s) | 1 |
| Private Key Passphrase Changer | Required fields: key, oldPassphrase, newPassphrase | 1 |
| OAuth Token Inspector | clockSkewSeconds 0–600 | 1 |
| OpenID Connect ID Token Inspector | Required fields: token | 1 |
| Token Expiration Calculator | exp 0–4102444800, iat 0–4102444800, lifetimeSeconds 1–315360000 | 1 |
| Token Claims Viewer | Required fields: token | 1 |
| Token Signature Inspector | secretEncoding accepts 3 listed value(s) | 1 |
| TOTP Generator | digits 6–10, period 1–3600 | 1 |
| TOTP Validator | digits 6–10, period 1–3600, window 0–10 | 1 |
| HOTP Generator | digits 6–10, counter 0–9007199254740991, count 1–100 | 1 |
| HOTP Validator | digits 6–10, counter 0–9007199254740991, lookAhead 0–100 | 1 |
| OTP Secret Generator | bytes 10–64 | 1 |
| OTP Authentication URI Generator | digits 6–8, period 1–3600, counter 0–2147483647 | 1 |
| OTP Authentication QR Code Generator | digits 6–8, period 1–3600, counter 0–2147483647 | 1 |
| OTP Authentication URI Parser | Required fields: uri | 1 |
| TOTP Time Step Calculator | period 1–86400, t0 0–4102444800 | 1 |
| HOTP Counter Calculator | counter 0–9007199254740991, resyncWindow 0–1000 | 1 |
| Text Encryption / Decryption | iterations 100000–5000000 | 1 |
| File Encryption / Decryption | 1–1 file(s), iterations 100000–5000000 | 1 |
| Image Encryption / Decryption | 1–1 file(s), iterations 100000–5000000 | 1 |
| PDF Encryption / Decryption | 1–1 file(s), iterations 100000–5000000 | 1 |
| JSON Encryption / Decryption | iterations 100000–5000000 | 1 |
| XML Encryption / Decryption | iterations 100000–5000000 | 1 |
| YAML Encryption / Decryption | iterations 100000–5000000 | 1 |
| Password-Based File Encryption / Decryption | 1–1 file(s), iterations 100000–5000000 | 1 |
| PGP Message Encryption / Decryption | operation accepts 2 listed value(s) | 1 |
| PGP File Encryption / Decryption | 1–1 file(s) | 1 |
| PGP Signature Generator | type accepts 2 listed value(s) | 1 |
| PGP Signature Validator | Required fields: message, publicKey | 1 |
| PGP Key Inspector | Required fields: key | 1 |
| Encrypted File Format Inspector | 1–1 file(s) | 1 |
| Hash Format Detector | Required fields: hash | 1 |
| Hash Algorithm Identifier | Required fields: hash | 1 |
| Hash Length Calculator | outputLengthBytes 0–1024 | 1 |
| Hash Comparison Tool | Required fields: hashA, hashB | 1 |
| Hash Format Validator | algorithm accepts 25 listed value(s) | 1 |
| Hash Collision Demonstrator | bits 8–36 on a truncated digest, stops after 6,000,000 attempts | 1 |
| Hash Avalanche Effect Visualizer | bitToFlip 0–100000 | 1 |
| Hash Performance Benchmark | megabytes 1–64 | 1 |
| Encryption Performance Benchmark | megabytes 1–32 | 1 |
| Encryption Key Size Calculator | bits 56–16384, targetSecurityBits 80–256 | 1 |
| Encryption Output Size Calculator | plaintextBytes 0–2147483647 | 1 |
| Encryption Mode Comparison | No configurable fields | 1 |
| Cryptographic Key Strength Analyzer | bits 40–16384 | 1 |
| Password Strength Checker | Required fields: password | 1 |
| Password Entropy Calculator | length 1–1000, poolSize 2–100000 | 1 |
| Cryptographic Configuration Analyzer | Required fields: config | 1 |
| Weak Algorithm Detector | Required fields: code | 1 |
| Cryptographic Algorithm Compatibility Checker | algorithm accepts 20 listed value(s) | 1 |
| Padding Format Inspector | inputEncoding accepts 2 listed value(s) | 1 |
| PKCS#7 Padding / Unpadding | operation accepts 2 listed value(s) | 1 |
| ML-KEM Key Pair Generator | parameterSet accepts 3 listed value(s) | 1 |
| ML-KEM Encapsulation / Decapsulation | operation accepts 2 listed value(s) | 1 |
| ML-DSA Key Pair Generator | parameterSet accepts 3 listed value(s) | 1 |
| ML-DSA Signature Generator | inputEncoding accepts 4 listed value(s) | 1 |
| ML-DSA Signature Validator | inputEncoding accepts 4 listed value(s) | 1 |
| SLH-DSA Key Pair Generator | parameterSet accepts 12 listed value(s) | 1 |
| SLH-DSA Signature Generator | inputEncoding accepts 4 listed value(s) | 1 |
| SLH-DSA Signature Validator | inputEncoding accepts 4 listed value(s) | 1 |
| Post-Quantum Algorithm Comparison | No configurable fields | 1 |
| Encryption Reference | section accepts 3 listed value(s) | 1 |
| Hashing Reference | section accepts 3 listed value(s) | 1 |
| Symmetric Encryption Reference | section accepts 3 listed value(s) | 1 |
| Asymmetric Encryption Reference | section accepts 3 listed value(s) | 1 |
| AES Reference | section accepts 3 listed value(s) | 1 |
| RSA Reference | section accepts 3 listed value(s) | 1 |
| ECC Reference | section accepts 3 listed value(s) | 1 |
| ChaCha20 Reference | section accepts 3 listed value(s) | 1 |
| SHA Reference | section accepts 3 listed value(s) | 1 |
| HMAC Reference | section accepts 2 listed value(s) | 1 |
| BCrypt Reference | section accepts 2 listed value(s) | 1 |
| SCrypt Reference | section accepts 2 listed value(s) | 1 |
| Argon2 Reference | section accepts 3 listed value(s) | 1 |
| PBKDF2 Reference | section accepts 2 listed value(s) | 1 |
| HKDF Reference | section accepts 2 listed value(s) | 1 |
| Digital Signature Reference | section accepts 3 listed value(s) | 1 |
| Key Exchange Reference | section accepts 3 listed value(s) | 1 |
| Encryption Modes Reference | section accepts 3 listed value(s) | 1 |
| Cryptographic Padding Reference | section accepts 4 listed value(s) | 1 |
| Salt, Pepper, IV and Nonce Reference | section accepts 3 listed value(s) | 1 |
| Password Hashing Reference | section accepts 3 listed value(s) | 1 |
| SSL/TLS Cryptography Reference | section accepts 4 listed value(s) | 1 |
| Certificate and PKI Reference | section accepts 4 listed value(s) | 1 |
| OTP Authentication Reference | section accepts 3 listed value(s) | 1 |
| Post-Quantum Cryptography Reference | section accepts 3 listed value(s) | 1 |
| Cryptography Best Practices | section accepts 4 listed value(s) | 1 |
