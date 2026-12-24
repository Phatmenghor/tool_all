# JWT Tools

Developer Tools contains 13 JWT groups. The manifest covers 251 tools. Two companion tools, `jwt-encoder-decoder` and `jws-inspector`, have primary placement in Encoding & Decoding and use the JWT engines.

## Ownership and placement

- V64 creates 244 JWT primary definitions and two Encoding companion definitions. It updates the existing decoder and generator definitions and links them into JWT Tools. Their existing Security Tools placements and URLs carry forward.
- V64 links the five key and secret generators owned by Encryption & Hashing after V63 supplies their canonical definitions. The frontend adapters call the existing Crypto engines and use their option names and output formats.
- JWT-owned overlaps use category links from sibling groups. Links to the Crypto groups depend on V63. JWT-specific Base64URL validation wraps the shared Encoding codecs.
- The JWT change uses the repository’s existing `jose`, `@noble/curves` and WebCrypto implementations. It adds no dependency to the package manifest.

## Processing and trust

All registered JWT engines process input locally. Workspace history and sharing exclude all 253 registered slugs, including the Encoding companions. The workspace and documentation distinguish decoded contents from verified signatures and validated claims. The compact verifier rejects unsigned tokens and unsupported critical JWT headers, applies the configured algorithm allow-list and any declared JWK algorithm, and exposes the resulting policy. A blank allow-list in the UI uses the key-compatible defaults. Use an explicit algorithm allow-list and issuer, audience and time policy for authentication decisions.

The algorithm-confusion checker checks key family and algorithm configuration. OAuth, OIDC and token lifecycle simulations use a disposable in-memory issuer and fixture keys. Discovery consumes pasted JSON. The request tools generate text and the integration tools generate code or configuration for review.

## Scope by group

| Group | Tools | Supported scope and limits |
| --- | ---: | --- |
| JWT Encoding & Decoding | 13 | Compact structure and claim data. The decoder performs inspection only. |
| JWT Validation & Verification | 15 | Signature verification and selected claim policy checks. A claim-only check is scoped to the fields named by the tool. |
| JWT Signing Algorithms | 16 | HS, RS, PS, ES, ES256K and EdDSA with Ed25519 and Ed448. Support depends on the key type and platform primitives. |
| JWT Claims & Token Management | 21 | Claim creation and checks, demo access, refresh and ID tokens, and local lifecycle models. |
| JWS - JSON Web Signature | 13 | Compact, flattened and general serialization, detached payloads and RFC 7797 payload handling. |
| JWE - JSON Web Encryption | 17 | RSA-OAEP, AES wrapping, ECDH-ES, PBES2 and direct keys. RSA1_5 and compression are refused. PBES2 is capped at 1,000,000 iterations. |
| JWK & JWKS Management | 23 | JWK and JWKS inspection and PEM/DER conversion. Self-signed certificate generation covers RSA, NIST EC and Ed25519 keys without extensions. |
| Keys & Secrets | 14 | Generation, format conversion and key configuration checks. Strength estimates describe input characteristics. |
| OAuth 2.0 & OpenID Connect | 27 | Local request builders, pasted discovery metadata and fake flows. ID-token validation requires a key for a verified verdict. |
| JWT Security & Analysis | 21 | Static findings and defensive configuration checks. Run signature and claim verification separately. |
| Integration & Configuration | 26 | Generated examples and configuration scaffolds. Toolchain verification is recorded in the test report. |
| Testing & Diagnostics | 17 | Disposable test data, local simulation and browser measurements. Timing varies with the device. |
| Learning & References | 28 | Offline bilingual references covering JWT, JOSE, OAuth and OIDC. |

## Per-tool scope

The workspace displays these limits beside the inputs. When a tool has no separate limit description, the table gives its stated scope.

### JWT Encoding & Decoding

| Tool | Scope |
| --- | --- |
| JWT Encoder (`jwt-encoder`) | Signs in your browser with the key you paste. It never contacts a server and never stores the key, but a pasted production key is still a risk: use throwaway keys. |
| JWT Decoder (`jwt-decoder`) | Decode only. It cannot tell a genuine token from a forged one. |
| JWT Generator (`jwt-generator`) | Generated tokens are only as trustworthy as the key you sign with. Random jti values make the output differ on every run. |
| JWT Header Decoder (`jwt-header-decoder`) | The header is attacker-controlled. Never use alg, jku, x5u or jwk from it to choose your key or algorithm. |
| JWT Payload Decoder (`jwt-payload-decoder`) | Claims are unverified. Encrypted tokens (JWE) cannot be read here. |
| JWT Signature Inspector (`jwt-signature-inspector`) | Reports sizes and encodings only. A correct length does not mean the signature is valid. |
| JWT Token Parser (`jwt-token-parser`) | Compact tokens only (three parts). Detached payloads and JWE need their own tools. |
| JWT Token Viewer (`jwt-token-viewer`) | Read-only text; it never checks the token. |
| JWT Token Editor (`jwt-token-editor`) | Editing a token never makes it trusted. Re-signing is done with the key you paste; keep it a throwaway test key. |
| JWT Token Formatter (`jwt-token-formatter`) | Formatting is cosmetic. Never treat a re-encoded token as the original. |
| JWT Token Comparison (`jwt-token-comparison`) | Compares top-level members by value. It does not say which token is valid. |
| JWT Token Size Calculator (`jwt-token-size-calculator`) | The limits listed are common defaults; your servers and proxies may differ. |
| JWT Base64URL Encoder / Decoder (`jwt-base64url-encoder-decoder`) | Handles up to 1,000,000 characters. Base64URL is an encoding, not encryption: it hides nothing. |

### JWT Validation & Verification

| Tool | Scope |
| --- | --- |
| JWT Validator (`jwt-validator`) | Checks what you configure. It cannot know your revocation list, session state or tenant rules. |
| JWT Signature Validator (`jwt-signature-validator`) | A valid signature proves who signed, not that the claims are acceptable. ES, PS and EdDSA are checked with WebCrypto or noble. |
| JWT Header Validator (`jwt-header-validator`) | Structure and hazards only. It does not verify the signature. |
| JWT Payload Validator (`jwt-payload-validator`) | Checks types, not meaning. Application-specific claims are not interpreted. |
| JWT Claims Validator (`jwt-claims-validator`) | Without a key the claims are read from an unverified token. Compare issuer and audience as exact strings. |
| JWT Algorithm Validator (`jwt-algorithm-validator`) | Static check of header and key type; the signature is not verified. |
| JWT Expiration Validator (`jwt-expiration-validator`) | Time comes from your device clock unless you set 'now'. |
| JWT Issuer Validator (`jwt-issuer-validator`) | Trailing slashes and case matter: https://a/ and https://a differ. No discovery document is fetched. |
| JWT Audience Validator (`jwt-audience-validator`) | Matches exact strings; it does not resolve URLs or wildcards. |
| JWT Subject Validator (`jwt-subject-validator`) | sub is only unique within its issuer; combine it with iss. |
| JWT Not Before Validator (`jwt-not-before-validator`) | Tokens without nbf pass unless you tick 'Require nbf'. |
| JWT Issued At Validator (`jwt-issued-at-validator`) | iat is set by the issuer and is only as honest as the signature makes it. |
| JWT Clock Skew Validator (`jwt-clock-skew-validator`) | Skew is a workaround for unsynchronised clocks. It cannot say whose clock is wrong. |
| JWT Token Structure Validator (`jwt-token-structure-validator`) | Checks shape only. A well-formed token can still be forged. |
| JWT Token Verification Tester (`jwt-token-verification-tester`) | Cannot recover a missing key. It reports reasons from what it can check locally; tampering and a different key look identical to a signature check. |

### JWT Signing Algorithms

| Tool | Scope |
| --- | --- |
| JWT HS256 Generator / Validator (`jwt-hs256-generator-validator`) | Validation never reads the algorithm from the token: only HS256 is accepted. Keys and tokens are processed in your browser and are not stored. |
| JWT HS384 Generator / Validator (`jwt-hs384-generator-validator`) | Validation never reads the algorithm from the token: only HS384 is accepted. Keys and tokens are processed in your browser and are not stored. |
| JWT HS512 Generator / Validator (`jwt-hs512-generator-validator`) | Validation never reads the algorithm from the token: only HS512 is accepted. Keys and tokens are processed in your browser and are not stored. |
| JWT RS256 Generator / Validator (`jwt-rs256-generator-validator`) | Validation never reads the algorithm from the token: only RS256 is accepted. Keys and tokens are processed in your browser and are not stored. |
| JWT RS384 Generator / Validator (`jwt-rs384-generator-validator`) | Validation never reads the algorithm from the token: only RS384 is accepted. Keys and tokens are processed in your browser and are not stored. |
| JWT RS512 Generator / Validator (`jwt-rs512-generator-validator`) | Validation never reads the algorithm from the token: only RS512 is accepted. Keys and tokens are processed in your browser and are not stored. |
| JWT PS256 Generator / Validator (`jwt-ps256-generator-validator`) | Validation never reads the algorithm from the token: only PS256 is accepted. Keys and tokens are processed in your browser and are not stored. |
| JWT PS384 Generator / Validator (`jwt-ps384-generator-validator`) | Validation never reads the algorithm from the token: only PS384 is accepted. Keys and tokens are processed in your browser and are not stored. |
| JWT PS512 Generator / Validator (`jwt-ps512-generator-validator`) | Validation never reads the algorithm from the token: only PS512 is accepted. Keys and tokens are processed in your browser and are not stored. |
| JWT ES256 Generator / Validator (`jwt-es256-generator-validator`) | Validation never reads the algorithm from the token: only ES256 is accepted. Keys and tokens are processed in your browser and are not stored. |
| JWT ES384 Generator / Validator (`jwt-es384-generator-validator`) | Validation never reads the algorithm from the token: only ES384 is accepted. Keys and tokens are processed in your browser and are not stored. |
| JWT ES512 Generator / Validator (`jwt-es512-generator-validator`) | Validation never reads the algorithm from the token: only ES512 is accepted. Keys and tokens are processed in your browser and are not stored. |
| JWT ES256K Generator / Validator (`jwt-es256k-generator-validator`) | Validation never reads the algorithm from the token: only ES256K is accepted. Keys and tokens are processed in your browser and are not stored. |
| JWT EdDSA Generator / Validator (`jwt-eddsa-generator-validator`) | Validation never reads the algorithm from the token: only EdDSA is accepted. Keys and tokens are processed in your browser and are not stored. |
| JWT Signing Algorithm Comparison (`jwt-signing-algorithm-comparison`) | Speed classes are qualitative and the data is static reference knowledge; measure with the benchmark tool for your browser. |
| JWT Algorithm Compatibility Checker (`jwt-algorithm-compatibility-checker`) | Library notes reflect documented support and are not tested here. Only the first key is compared with the token. |

### JWT Claims & Token Management

| Tool | Scope |
| --- | --- |
| JWT Claims Generator (`jwt-claims-generator`) | Claims only; use a JWT generator to sign. The browser cannot know your real issuer or audience values. |
| JWT Claims Editor (`jwt-claims-editor`) | Edits claims only; it does not re-sign the token. |
| JWT Custom Claims Generator (`jwt-custom-claims-generator`) | A fixed list of public (IANA-registered) names is kept as-is; the full registry is not bundled. |
| JWT Registered Claims Inspector (`jwt-registered-claims-inspector`) | Reads claims only: no signature check, no semantic check of iss/aud values. |
| JWT Claims Comparison (`jwt-claims-comparison`) | Compares decoded claims; it says nothing about which signature is valid. |
| JWT Claims Extractor (`jwt-claims-extractor`) | Supports dotted and [n] paths only, not wildcards or filters. |
| JWT Expiration Calculator (`jwt-expiration-calculator`) | Times are UTC and use your device clock unless you set now. |
| JWT Remaining Lifetime Calculator (`jwt-remaining-lifetime-calculator`) | The token is only decoded: an expired state here is a reading of exp, not a verification. |
| JWT Issued At Calculator (`jwt-issued-at-calculator`) | Reads iat only; it cannot tell whether the issuer's clock or yours is wrong. |
| JWT Not Before Calculator (`jwt-not-before-calculator`) | Reads or computes nbf only; it does not decide whether skew is acceptable for your service. |
| JWT Timestamp Converter (`jwt-timestamp-converter`) | Dates before year 1 or after 9999 are shown without a UTC string. Auto detection is a digit-count heuristic. |
| JWT Token Lifetime Calculator (`jwt-token-lifetime-calculator`) | Guideline limits are common practice, not a standard: your threat model decides. |
| JWT Token ID Generator (`jwt-token-id-generator`) | Uses crypto.getRandomValues. UUIDv7 embeds a millisecond timestamp, which reveals the creation time. |
| JWT Access Token Generator (`jwt-access-token-generator`) | Signing happens in your browser. Without a key it uses the public demo key: that token is for tests only. |
| JWT Refresh Token Generator (`jwt-refresh-token-generator`) | Signing happens in your browser. Without a key it uses the public demo key: that token is for tests only. |
| JWT ID Token Generator (`jwt-id-token-generator`) | A real ID token must be issued by your provider after authentication; this builds test tokens only. The demo key is public. |
| JWT Token Pair Generator (`jwt-token-pair-generator`) | Signing happens in your browser. Without a key it uses the public demo key: that token is for tests only. |
| JWT Token Refresh Simulator (`jwt-token-refresh-simulator`) | A deterministic in-memory model with a fake server: it teaches the flow but is not your real provider, storage or network. |
| JWT Token Revocation Simulator (`jwt-token-revocation-simulator`) | A deterministic in-memory model with a fake server: it teaches the flow but is not your real provider, storage or network. |
| JWT Token Rotation Simulator (`jwt-token-rotation-simulator`) | A deterministic in-memory model with a fake server: it teaches the flow but is not your real provider, storage or network. |
| JWT Session Lifecycle Simulator (`jwt-session-lifecycle-simulator`) | A deterministic in-memory model with a fake server: it teaches the flow but is not your real provider, storage or network. |

### JWS - JSON Web Signature

| Tool | Scope |
| --- | --- |
| JWS Generator (`jws-generator`) | Everything runs in your browser; keys and payloads are never stored or sent. |
| JWS Decoder (`jws-decoder`) | Decode only: nothing is verified. Detached payloads need the payload option. |
| JWS Validator (`jws-validator`) | Verifies signatures only; it does not validate JWT claims such as exp or aud (use the JWT validators for that). |
| JWS Signature Generator (`jws-signature-generator`) | Everything runs in your browser; keys and payloads are never stored or sent. |
| JWS Signature Validator (`jws-signature-validator`) | Checks one signature; the advanced sample intentionally uses the wrong algorithm to show the rejection. |
| JWS Header Inspector (`jws-header-inspector`) | Decode only: nothing is verified. |
| JWS Payload Inspector (`jws-payload-inspector`) | Decode only; large payloads are cut in the preview (the byte count is exact). |
| JWS Compact Serialization Converter (`jws-compact-serialization-converter`) | Compact form cannot hold an unprotected header or several signatures: those inputs are refused, never silently dropped. Not verified. |
| JWS JSON Serialization Converter (`jws-json-serialization-converter`) | A multi-signature JWS cannot become flattened. Converting does not verify anything. |
| JWS Detached Payload Generator (`jws-detached-payload-generator`) | RFC 7797 receivers must support b64 false; the unencoded payload must be UTF-8 text and compact form needs it detached. |
| JWS Detached Payload Validator (`jws-detached-payload-validator`) | The payload must match byte for byte, including line endings. |
| JWS Multiple Signature Generator (`jws-multiple-signature-generator`) | Randomized algorithms (PS*, ES*) give a different JWS on every run; use RS256, HS or EdDSA for reproducible output. Max 20 signers. |
| JWS Multiple Signature Validator (`jws-multiple-signature-validator`) | Keys come only from what you paste: no JWKS URL is ever fetched. Signature validity only, no claim checks. |

### JWE - JSON Web Encryption

| Tool | Scope |
| --- | --- |
| JWE Encryption / Decryption (`jwe-encryption-decryption`) | RSA1_5 is deliberately not offered (Bleichenbacher padding-oracle attacks). Compressed content (zip) is not produced and compressed input is refused to avoid decompression bombs. Runs entirely in the browser with the jose library. |
| JWE Generator (`jwe-generator`) | When no key is given the generated key is shown once and never stored. RSA1_5 is deliberately not offered (Bleichenbacher padding-oracle attacks). Compressed content (zip) is not produced and compressed input is refused to avoid decompression bombs. Runs entirely in the browser with the jose library. |
| JWE Structure Inspector (`jwe-structure-inspector`) | Decode only: a JWE cannot be read or checked for authenticity without the recipient key. |
| JWE Header Decoder (`jwe-header-decoder`) | Decode only: it never claims the message is authentic, and an unprotected header can be changed by anyone. |
| JWE Algorithm Inspector (`jwe-algorithm-inspector`) | Reference information from RFC 7518; it does not test a key or a message. |
| JWE Compact Serialization Converter (`jwe-compact-serialization-converter`) | Compact cannot carry aad, several recipients or unprotected headers: the tool refuses instead of dropping them. |
| JWE JSON Serialization Converter (`jwe-json-serialization-converter`) | Converting does not add recipients: to encrypt to several recipients use an encryption tool with a general serialization per key. |
| JWE RSA-OAEP Encryption / Decryption (`jwe-rsa-oaep-encryption-decryption`) | RSA1_5 is deliberately not offered (Bleichenbacher padding-oracle attacks). Compressed content (zip) is not produced and compressed input is refused to avoid decompression bombs. Runs entirely in the browser with the jose library. |
| JWE RSA-OAEP-256 Encryption / Decryption (`jwe-rsa-oaep-256-encryption-decryption`) | RSA1_5 is deliberately not offered (Bleichenbacher padding-oracle attacks). Compressed content (zip) is not produced and compressed input is refused to avoid decompression bombs. Runs entirely in the browser with the jose library. |
| JWE AES Key Wrap Encryption / Decryption (`jwe-aes-key-wrap-encryption-decryption`) | AES Key Wrap: the shared key must be exactly the size of the chosen algorithm and must stay secret on both sides. RSA1_5 is deliberately not offered (Bleichenbacher padding-oracle attacks). Compressed content (zip) is not produced and compressed input is refused to avoid decompression bombs. Runs entirely in the browser with the jose library. |
| JWE AES-GCM Encryption / Decryption (`jwe-aes-gcm-encryption-decryption`) | With dir the same key encrypts every message: AES-GCM random 96-bit nonces are safe only up to about 2^32 messages per key. RSA1_5 is deliberately not offered (Bleichenbacher padding-oracle attacks). Compressed content (zip) is not produced and compressed input is refused to avoid decompression bombs. Runs entirely in the browser with the jose library. |
| JWE AES-GCM Key Wrap Encryption / Decryption (`jwe-aes-gcm-key-wrap-encryption-decryption`) | AES-GCM Key Wrap: the shared key must be exactly the size of the chosen algorithm and must stay secret on both sides. RSA1_5 is deliberately not offered (Bleichenbacher padding-oracle attacks). Compressed content (zip) is not produced and compressed input is refused to avoid decompression bombs. Runs entirely in the browser with the jose library. |
| JWE ECDH-ES Encryption / Decryption (`jwe-ecdh-es-encryption-decryption`) | Only NIST P-256/384/521 and X25519/X448 recipient keys; the ephemeral key is generated by the library (no fixed epk), so output differs every run. secp256k1 is not valid for JWE ECDH-ES. RSA1_5 is deliberately not offered (Bleichenbacher padding-oracle attacks). Compressed content (zip) is not produced and compressed input is refused to avoid decompression bombs. Runs entirely in the browser with the jose library. |
| JWE PBES2 Encryption / Decryption (`jwe-pbes2-encryption-decryption`) | Decryption refuses p2c above 1000000 (denial-of-service guard) and the strength is only as good as the password. Samples use 10000 iterations for speed; use 600000 or more. RSA1_5 is deliberately not offered (Bleichenbacher padding-oracle attacks). Compressed content (zip) is not produced and compressed input is refused to avoid decompression bombs. Runs entirely in the browser with the jose library. |
| JWE Direct Encryption / Decryption (`jwe-direct-encryption-decryption`) | dir needs a key of exactly 128, 192, 256, 384 or 512 bits to match enc and the same key is reused for every message. RSA1_5 is deliberately not offered (Bleichenbacher padding-oracle attacks). Compressed content (zip) is not produced and compressed input is refused to avoid decompression bombs. Runs entirely in the browser with the jose library. |
| JWE Nested JWT Generator (`jwe-nested-jwt-generator`) | Sign-then-encrypt only (the recommended order); the inner token is signed with a fresh signature each run for randomized algorithms. RSA1_5 is deliberately not offered (Bleichenbacher padding-oracle attacks). Compressed content (zip) is not produced and compressed input is refused to avoid decompression bombs. Runs entirely in the browser with the jose library. |
| JWE Nested JWT Decoder (`jwe-nested-jwt-decoder`) | Decrypting proves integrity of the envelope only; the inner signature is verified only when a verification key is supplied. Compressed JWE content is refused. |

### JWK & JWKS Management

| Tool | Scope |
| --- | --- |
| JWK Generator (`jwk-generator`) | Keys come from the browser CSPRNG (WebCrypto, or noble for secp256k1/Ed25519/Ed448). RSA is limited to 2048, 3072 and 4096 bits. Private keys are generated or read only in your browser and are never stored or sent anywhere. |
| JWK Viewer (`jwk-viewer`) | Viewing is not validation: use the JWK validator for the full rule check. Private members are redacted in the output. |
| JWK Editor (`jwk-editor`) | Only metadata can be edited; to change key material generate a new key. If you keep private members they appear in the output. |
| JWK Validator (`jwk-validator`) | Structural and consistency checks only: it cannot know whether a key is the one your issuer really uses, and it does not validate certificate chains. |
| JWKS Generator (`jwks-generator`) | Keys come from the browser CSPRNG (WebCrypto, or noble for secp256k1/Ed25519/Ed448). RSA is limited to 2048, 3072 and 4096 bits. Private keys are generated or read only in your browser and are never stored or sent anywhere. |
| JWKS Viewer (`jwks-viewer`) | It reads a pasted set only: it never downloads a jwks_uri. Private members are redacted. |
| JWKS Validator (`jwks-validator`) | Checks the set you paste; it cannot tell whether the set is the one your issuer serves. It validates structure, not trust. |
| JWKS Key Finder (`jwks-key-finder`) | Selecting a key is not verifying a token: pass the key to a verification tool. |
| JWKS Key Rotation Simulator (`jwks-key-rotation-simulator`) | A pure in-memory simulation with fake key ids: it creates no keys, cannot know your real cache behaviour and assumes every verifier honours the TTL. |
| JWK Thumbprint Generator (`jwk-thumbprint-generator`) | Thumbprints identify key material only; two different encodings of the same key give the same value, and the value says nothing about trust. |
| JWK Key ID Generator (`jwk-key-id-generator`) | Random and UUID kids differ on every run; store them with the key. |
| JWK to PEM Converter (`jwk-to-pem-converter`) | Symmetric (oct) keys have no PEM form. Private PEM is always PKCS#8 and unencrypted: protect it. |
| PEM to JWK Converter (`pem-to-jwk-converter`) | Only uncompressed EC points and the curves JOSE defines are supported; encrypted PKCS#8 is refused because the browser would need your passphrase. |
| JWK to DER Converter (`jwk-to-der-converter`) | Symmetric keys have no DER key structure. Private DER is unencrypted PKCS#8. |
| DER to JWK Converter (`der-to-jwk-converter`) | Only the key types JOSE defines are read; the strict DER reader refuses indefinite lengths and trailing bytes. |
| JWK to X.509 Converter (`jwk-to-x509-converter`) | The certificate is self-signed, v3 without extensions (no basicConstraints or key usage) and supports RSA, EC P-256/384/521 and Ed25519 only. A certificate trusted by others must be issued by a certificate authority: this tool cannot do that. ECDSA signatures are random, so EC output differs per run. |
| X.509 to JWK Converter (`x509-to-jwk-converter`) | The certificate is only read: its signature, dates, chain and revocation are not validated, so a key from a certificate is not thereby trusted. |
| JWK Public Key Extractor (`jwk-public-key-extractor`) | Symmetric keys have no public half. Always run the JWK validator with Must be public before publishing. |
| JWK Key Comparison (`jwk-key-comparison`) | Comparison uses public key material only (and k for symmetric keys); it does not compare certificates or metadata for meaning. |
| RSA JWK Generator (`rsa-jwk-generator`) | Keys come from the browser CSPRNG (WebCrypto, or noble for secp256k1/Ed25519/Ed448). RSA is limited to 2048, 3072 and 4096 bits. Private keys are generated or read only in your browser and are never stored or sent anywhere. |
| EC JWK Generator (`ec-jwk-generator`) | Keys come from the browser CSPRNG (WebCrypto, or noble for secp256k1/Ed25519/Ed448). RSA is limited to 2048, 3072 and 4096 bits. Private keys are generated or read only in your browser and are never stored or sent anywhere. |
| OKP JWK Generator (`okp-jwk-generator`) | Keys come from the browser CSPRNG (WebCrypto, or noble for secp256k1/Ed25519/Ed448). RSA is limited to 2048, 3072 and 4096 bits. Private keys are generated or read only in your browser and are never stored or sent anywhere. |
| Symmetric JWK Generator (`symmetric-jwk-generator`) | Keys come from the browser CSPRNG (WebCrypto, or noble for secp256k1/Ed25519/Ed448). RSA is limited to 2048, 3072 and 4096 bits. Private keys are generated or read only in your browser and are never stored or sent anywhere. |

### Keys & Secrets

| Tool | Scope |
| --- | --- |
| JWT Secret Generator (`jwt-secret-generator`) | A shared secret lets anyone who holds it forge tokens: prefer asymmetric keys when verifiers are separate services. |
| HMAC Secret Generator (`hmac-secret-generator`) | Uses the Encryption & Hashing engine. Each run draws fresh random material. |
| RSA Key Pair Generator (`rsa-key-pair-generator`) | Uses the Encryption & Hashing engine. Each run draws fresh random material. |
| ECC Key Pair Generator (`ecc-key-pair-generator`) | Uses the Encryption & Hashing engine. Each run draws fresh random material. |
| Ed25519 Key Pair Generator (`ed25519-key-pair-generator`) | Uses the Encryption & Hashing engine. Each run draws fresh random material. |
| Ed448 Key Pair Generator (`ed448-key-pair-generator`) | Uses the Encryption & Hashing engine. Each run draws fresh random material. |
| JWT Signing Key Generator (`jwt-signing-key-generator`) | Generate keys only on a device you trust. Keys made here are never stored or sent, but copy them into a secret manager and delete the page output. |
| JWT Verification Key Generator (`jwt-verification-key-generator`) | Works on unencrypted keys only; encrypted PKCS#8 must be decrypted first. |
| JWT Key Fingerprint Generator (`jwt-key-fingerprint-generator`) | Computes the RFC 7638 JWK thumbprint and the SHA-256 fingerprint of the public key's DER form. |
| JWT Public Key Extractor (`jwt-public-key-extractor`) | Works on unencrypted keys only; encrypted PKCS#8 must be decrypted first. |
| JWT Key Strength Analyzer (`jwt-key-strength-analyzer`) | Judges size and type only; it cannot know whether a key was generated with a good random source. |
| JWT Secret Strength Analyzer (`jwt-secret-strength-analyzer`) | A statistical estimate: it cannot know if a secret was copied from a leaked list beyond a few well-known values. |
| JWT Signing Key Compatibility Checker (`jwt-signing-key-compatibility-checker`) | Shows which JWS algorithms a key can sign and verify with, and why the others do not fit. |
| JWT Public and Private Key Matcher (`jwt-public-and-private-key-matcher`) | Checks that a public key really belongs to a private key by deriving the public half and comparing. |

### OAuth 2.0 & OpenID Connect

| Tool | Scope |
| --- | --- |
| OAuth Access Token Inspector (`oauth-access-token-inspector`) | Decode only. Whether a token is valid, revoked or accepted is known only to the issuer (introspection) or to a verifier holding the key. |
| OAuth Refresh Token Inspector (`oauth-refresh-token-inspector`) | Decode only. Whether a token is valid, revoked or accepted is known only to the issuer (introspection) or to a verifier holding the key. |
| OAuth Token Response Viewer (`oauth-token-response-viewer`) | Headers are not part of a pasted body, so cache headers cannot be checked here. |
| OAuth Scope Inspector (`oauth-scope-inspector`) | Splits a scope string, validates its syntax, explains OIDC scopes and flags risky or duplicated values. |
| OAuth Authorization URL Generator (`oauth-authorization-url-generator`) | It does not know your provider's registered redirect URIs; the server rejects an unregistered one. |
| OAuth Authorization Request Builder (`oauth-authorization-request-builder`) | It does not know your provider's registered redirect URIs; the server rejects an unregistered one. |
| OAuth Token Request Builder (`oauth-token-request-builder`) | It only writes the request text; it cannot send it (browsers block cross-origin calls to most token endpoints). |
| OAuth State Generator (`oauth-state-generator`) | Values come from the browser CSPRNG and differ on every run. Store them in the user session, not in the URL history. |
| OAuth Nonce Generator (`oauth-nonce-generator`) | Values come from the browser CSPRNG and differ on every run. Store them in the user session, not in the URL history. |
| OAuth PKCE Code Verifier Generator (`oauth-pkce-code-verifier-generator`) | Random on every run; keep it client-side until the token request. |
| OAuth PKCE Code Challenge Generator (`oauth-pkce-code-challenge-generator`) | Computes the PKCE code challenge for a verifier: BASE64URL(SHA-256(verifier)) for S256. |
| OAuth PKCE Validator (`oauth-pkce-validator`) | Checks that a verifier matches a challenge and that the verifier follows the RFC 7636 character and length rules. |
| OAuth Token Introspection Request Generator (`oauth-token-introspection-request-generator`) | Writes the request only; the secret is a placeholder and nothing is sent. |
| OAuth Token Revocation Request Generator (`oauth-token-revocation-request-generator`) | Writes the request only; the secret is a placeholder and nothing is sent. |
| OAuth Client Credentials Request Generator (`oauth-client-credentials-request-generator`) | Writes the request only; the secret is a placeholder and nothing is sent. |
| OAuth Authorization Code Flow Simulator (`oauth-authorization-code-flow-simulator`) | A teaching simulation on an imaginary in-memory server with fake issuer https://issuer.example.test. It shows the protocol rules, not your provider's behaviour. |
| OAuth Client Credentials Flow Simulator (`oauth-client-credentials-flow-simulator`) | A teaching simulation on an imaginary in-memory server with fake issuer https://issuer.example.test. It shows the protocol rules, not your provider's behaviour. |
| OAuth Refresh Token Flow Simulator (`oauth-refresh-token-flow-simulator`) | A teaching simulation on an imaginary in-memory server with fake issuer https://issuer.example.test. It shows the protocol rules, not your provider's behaviour. |
| OAuth Device Authorization Flow Simulator (`oauth-device-authorization-flow-simulator`) | A teaching simulation on an imaginary in-memory server with fake issuer https://issuer.example.test. It shows the protocol rules, not your provider's behaviour. |
| OpenID Connect ID Token Decoder (`openid-connect-id-token-decoder`) | Decode only: use the ID token validator with the provider's JWKS key to verify it. |
| OpenID Connect ID Token Validator (`openid-connect-id-token-validator`) | It cannot fetch the provider's JWKS (nothing is sent): paste the key. The key set must come from the provider's discovery document, never from the token. |
| OpenID Connect Discovery Document Viewer (`openid-connect-discovery-document-viewer`) | Works on pasted JSON only. Fetching a live document needs the provider's CORS headers and is deliberately not done here. |
| OpenID Connect Discovery Document Validator (`openid-connect-discovery-document-validator`) | Static checks of the pasted JSON; it cannot reach the endpoints to see whether they respond. |
| OpenID Connect UserInfo Response Viewer (`openid-connect-userinfo-response-viewer`) | Reads a UserInfo response, groups its claims by scope and checks the sub rule and claim types. |
| OpenID Connect Claims Inspector (`openid-connect-claims-inspector`) | Classifies every claim of an ID token or JSON as registered, OIDC standard or custom and checks standard claim types. |
| OpenID Connect Logout URL Generator (`openid-connect-logout-url-generator`) | The post-logout URI must be registered with the provider; this tool cannot know that. |
| OpenID Connect Authentication Flow Simulator (`openid-connect-authentication-flow-simulator`) | A teaching simulation on an imaginary in-memory server with fake issuer https://issuer.example.test. It shows the protocol rules, not your provider's behaviour. |

### JWT Security & Analysis

| Tool | Scope |
| --- | --- |
| JWT Security Analyzer (`jwt-security-analyzer`) | Static analysis only: it reads the token as pasted and cannot know how your server validates it. Report text is English. |
| JWT Vulnerability Risk Analyzer (`jwt-vulnerability-risk-analyzer`) | Static analysis only: it reads the token as pasted and cannot know how your server validates it. Report text is English. |
| JWT Weak Algorithm Detector (`jwt-weak-algorithm-detector`) | Static analysis only: it reads the token as pasted and cannot know how your server validates it. Report text is English. |
| JWT Unsigned Token Detector (`jwt-unsigned-token-detector`) | Static analysis only: it reads the token as pasted and cannot know how your server validates it. Report text is English. |
| JWT Algorithm Confusion Risk Checker (`jwt-algorithm-confusion-risk-checker`) | Static configuration check. Verify signatures separately with the configured key and explicit algorithm allow-list. |
| JWT Missing Claims Detector (`jwt-missing-claims-detector`) | Static analysis only: it reads the token as pasted and cannot know how your server validates it. Report text is English. |
| JWT Sensitive Data Detector (`jwt-sensitive-data-detector`) | Pattern based: it cannot recognise every kind of personal data and may flag harmless numbers. |
| JWT Sensitive Data Masking (`jwt-sensitive-data-masking`) | Masking is pattern based: review the result before sharing. The original token must still be treated as compromised if it was exposed. |
| JWT Expiration Risk Checker (`jwt-expiration-risk-checker`) | Static analysis only: it reads the token as pasted and cannot know how your server validates it. Report text is English. |
| JWT Excessive Lifetime Detector (`jwt-excessive-lifetime-detector`) | Static analysis only: it reads the token as pasted and cannot know how your server validates it. Report text is English. |
| JWT Replay Risk Analyzer (`jwt-replay-risk-analyzer`) | Static analysis only: it reads the token as pasted and cannot know how your server validates it. Report text is English. |
| JWT Header Security Analyzer (`jwt-header-security-analyzer`) | Static analysis only: it reads the token as pasted and cannot know how your server validates it. Report text is English. |
| JWT Payload Security Analyzer (`jwt-payload-security-analyzer`) | Static analysis only: it reads the token as pasted and cannot know how your server validates it. Report text is English. |
| JWT Key Configuration Analyzer (`jwt-key-configuration-analyzer`) | Strength is judged from size and simple patterns; it cannot prove a key is random. |
| JWT Audience Configuration Analyzer (`jwt-audience-configuration-analyzer`) | Static analysis only: it reads the token as pasted and cannot know how your server validates it. Report text is English. |
| JWT Issuer Configuration Analyzer (`jwt-issuer-configuration-analyzer`) | Static analysis only: it reads the token as pasted and cannot know how your server validates it. Report text is English. |
| JWT Token Storage Security Checker (`jwt-token-storage-security-checker`) | Guidance from general web security practice; it cannot inspect your application. |
| JWT Cookie Security Checker (`jwt-cookie-security-checker`) | Parses one Set-Cookie line with simple rules; it does not apply every browser's quirks. |
| JWT Authorization Header Inspector (`jwt-authorization-header-inspector`) | It checks one header line and does not decode or verify the token's content. |
| JWT Security Configuration Generator (`jwt-security-configuration-generator`) | A generic template: it cannot know your regulatory or product requirements. |
| JWT Security Best Practices Checker (`jwt-security-best-practices-checker`) | It only knows what the token and your answers say; unknown items do not count toward the score. |

### Integration & Configuration

| Tool | Scope |
| --- | --- |
| Spring Boot JWT Configuration Generator (`spring-boot-jwt-configuration-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| Spring Security JWT Configuration Generator (`spring-security-jwt-configuration-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| Spring Security OAuth2 Resource Server Generator (`spring-security-oauth2-resource-server-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| Spring Security OAuth2 Client Generator (`spring-security-oauth2-client-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| Java JWT Code Generator (`java-jwt-code-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| JavaScript JWT Code Generator (`javascript-jwt-code-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| TypeScript JWT Code Generator (`typescript-jwt-code-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| Node.js JWT Configuration Generator (`nodejs-jwt-configuration-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| Next.js JWT Configuration Generator (`nextjs-jwt-configuration-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| Python JWT Code Generator (`python-jwt-code-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| Django JWT Configuration Generator (`django-jwt-configuration-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| FastAPI JWT Configuration Generator (`fastapi-jwt-configuration-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| ASP.NET Core JWT Configuration Generator (`asp-net-core-jwt-configuration-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| C# JWT Code Generator (`csharp-jwt-code-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| PHP JWT Code Generator (`php-jwt-code-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| Laravel JWT Configuration Generator (`laravel-jwt-configuration-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| Go JWT Code Generator (`go-jwt-code-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| Kotlin JWT Code Generator (`kotlin-jwt-code-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| Ruby JWT Code Generator (`ruby-jwt-code-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| Rust JWT Code Generator (`rust-jwt-code-generator`) | Generated text, not executed here. Only the syntax was checked automatically; build and test it in your project. |
| Keycloak JWT Configuration Generator (`keycloak-jwt-configuration-generator`) | Generated text, not executed here. Import the JSON in the admin console or with kcadm; client secrets are generated by Keycloak, never by this tool. The signing algorithm must also be enabled as a key provider in the realm. |
| Nginx JWT Authentication Configuration Generator (`nginx-jwt-authentication-configuration-generator`) | Generated text, not executed here. The configuration was not run through nginx here: run nginx -t with the modules installed. Values are limited to a safe character set because nginx cannot escape $ and ; in all contexts. |
| API Gateway JWT Configuration Generator (`api-gateway-jwt-configuration-generator`) | Generated text, not executed here. Parsed as YAML only; run it through your gateway's own validator (envoy --mode validate, kong config parse, cfn-lint). |
| JWT Authorization Header Generator (`jwt-authorization-header-generator`) | Generated text, not executed here. The token is only checked for allowed characters and size, not for validity. |
| JWT cURL Request Generator (`jwt-curl-request-generator`) | Generated text, not executed here. The command was not executed here (nothing is sent anywhere). Spot-checked with sh -n in tests. |
| JWT Postman Request Generator (`jwt-postman-request-generator`) | Generated text, not executed here. Importing needs Postman or a compatible client. Values containing {{ }} are refused because Postman would expand them. |

### Testing & Diagnostics

| Tool | Scope |
| --- | --- |
| JWT Playground (`jwt-playground`) | Algorithms that fit the key are allowed by default; set allowedAlgorithms to be stricter. No network use. |
| JWT Signing Playground (`jwt-signing-playground`) | ES and PS signatures are randomized, so they differ on every run even for identical input. |
| JWT Verification Playground (`jwt-verification-playground`) | Checks one key at a time; it does not fetch a JWKS from the network (paste it instead). |
| JWT Claims Playground (`jwt-claims-playground`) | Implements the RFC 7519 registered-claim checks, not application rules such as roles. |
| JWT Authentication Flow Simulator (`jwt-authentication-flow-simulator`) | A deterministic in-memory model with a fake server: it teaches the flow but is not your real provider, storage or network. |
| JWT Access and Refresh Token Simulator (`jwt-access-and-refresh-token-simulator`) | A deterministic in-memory model with a fake server: it teaches the flow but is not your real provider, storage or network. |
| JWT Sample Token Generator (`jwt-sample-token-generator`) | Tokens use the public demo key from the documentation. They are for tests only and the key is known to everyone. |
| JWT Test Case Generator (`jwt-test-case-generator`) | Covers common defects, not every possible attack. The demo key is public. |
| JWT Mock Token Generator (`jwt-mock-token-generator`) | Tokens use the public demo key from the documentation. They are for tests only and the key is known to everyone. |
| JWT Expired Token Generator (`jwt-expired-token-generator`) | Signs in your browser. With your own key the self-check uses that same key. |
| JWT Invalid Token Generator (`jwt-invalid-token-generator`) | Defects are built against the public demo key, so a signature-valid but otherwise broken token is only possible with that key. |
| JWT Token Comparison Tester (`jwt-token-comparison-tester`) | Semantic equality sorts object members, so key order and whitespace differences are ignored. |
| JWT Signature Compatibility Tester (`jwt-signature-compatibility-tester`) | ES256K has no second implementation here, so it is only round-tripped with this tool's own code. An algorithm the browser lacks is reported, not hidden. |
| JWT Encoding Round-Trip Tester (`jwt-encoding-round-trip-tester`) | Compares segments to this browser's JSON serializer; another library may order or escape differently. |
| JWT Algorithm Performance Benchmark (`jwt-algorithm-performance-benchmark`) | Measures this browser's crypto (WebCrypto and a JavaScript curve library), not a server library. Results vary from run to run. |
| JWT Authentication Error Analyzer (`jwt-authentication-error-analyzer`) | Pattern matching on common library messages (about 16 known causes). Messages from custom wrappers may not match. Report text is in English. |
| JWT Error Troubleshooter (`jwt-error-troubleshooter`) | Runs the checks this browser can run on the pasted token and key. It cannot see your server configuration. Report text is in English. |

### Learning & References

| Tool | Scope |
| --- | --- |
| JWT Reference (`jwt-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT Structure Reference (`jwt-structure-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT Header Reference (`jwt-header-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT Payload Reference (`jwt-payload-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT Signature Reference (`jwt-signature-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT Registered Claims Reference (`jwt-registered-claims-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT Custom Claims Reference (`jwt-custom-claims-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT Signing Algorithms Reference (`jwt-signing-algorithms-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT Expiration and Lifetime Reference (`jwt-expiration-and-lifetime-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT Access Token Reference (`jwt-access-token-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT Refresh Token Reference (`jwt-refresh-token-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT ID Token Reference (`jwt-id-token-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWS Reference (`jws-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWE Reference (`jwe-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWK Reference (`jwk-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWKS Reference (`jwks-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| OAuth 2.0 Reference (`oauth2-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| OpenID Connect Reference (`openid-connect-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| OAuth PKCE Reference (`oauth-pkce-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| OAuth Grant Types Reference (`oauth-grant-types-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| Bearer Token Reference (`bearer-token-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT Authentication Reference (`jwt-authentication-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT Authorization Reference (`jwt-authorization-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT Token Rotation Reference (`jwt-token-rotation-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT Token Revocation Reference (`jwt-token-revocation-reference`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT vs Session Authentication (`jwt-vs-session-authentication`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT vs Opaque Tokens (`jwt-vs-opaque-tokens`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |
| JWT Security Best Practices (`jwt-security-best-practices`) | Offline reference written for this tool. It summarises the standards: the RFC text is the authority. |

