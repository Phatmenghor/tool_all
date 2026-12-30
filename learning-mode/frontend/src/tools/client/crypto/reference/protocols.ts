import { sec, topic, type Topic } from "./data";

export const PROTOCOL_TOPICS: Record<string, Topic> = {
  "ssl-tls-cryptography-reference": topic(
    "TLS protects data in transit with a handshake (key exchange + authentication) and a record layer (AEAD). SSL 2/3 and TLS 1.0/1.1 are obsolete.",
    "TLS ការពារទិន្នន័យពេលបញ្ជូនដោយ handshake (key exchange + authentication) និង record layer (AEAD)។ SSL 2/3 និង TLS 1.0/1.1 ហួសសម័យ។",
    sec(
      "versions",
      "Versions",
      "កំណែ",
      `
TLS 1.3 (RFC 8446)|Use it: 1-RTT handshake, only AEAD ciphers, forward secrecy always.|ប្រើវា៖ forward secrecy ជានិច្ច។
TLS 1.2|Acceptable with ECDHE + AES-GCM / ChaCha20-Poly1305 only.|ទទួលយកបានជាមួយ ECDHE + AEAD។
TLS 1.0 / 1.1 / SSLv3|Deprecated (RFC 8996), disable.|បិទ។`,
    ),
    sec(
      "suites",
      "TLS 1.3 cipher suites",
      "ក្រុម cipher របស់ TLS 1.3",
      `
TLS_AES_128_GCM_SHA256|Mandatory to implement.|ចាំបាច់។
TLS_AES_256_GCM_SHA384|Higher margin.|សុវត្ថិភាពខ្ពស់ជាង។
TLS_CHACHA20_POLY1305_SHA256|Fast on devices without AES hardware.|លឿនលើឧបករណ៍គ្មាន AES hardware។`,
    ),
    sec(
      "hardening",
      "Hardening",
      "ការពង្រឹង",
      `
Forward secrecy|ECDHE (X25519 / P-256) key exchange.|ប្រើ ECDHE។
HSTS|Strict-Transport-Security forces HTTPS.|បង្ខំ HTTPS។
Certificates|ECDSA P-256 or RSA 2048+, SHA-256 signatures, SAN names, automated renewal.|SAN ត្រូវបន្តដោយស្វ័យប្រវត្តិ។
Disable|Compression, renegotiation, RC4, 3DES, export and NULL suites.|បិទវា។`,
    ),
  ),
  "certificate-and-pki-reference": topic(
    "Public key infrastructure binds public keys to identities with certificates signed by certificate authorities (CAs). X.509 v3 is the format (RFC 5280).",
    "PKI ភ្ជាប់កូនសោសាធារណៈទៅអត្តសញ្ញាណដោយវិញ្ញាបនបត្រដែលចុះហត្ថលេខាដោយ CA។ ទម្រង់ X.509 v3 (RFC 5280)។",
    sec(
      "fields",
      "Certificate fields",
      "ផ្នែកវិញ្ញាបនបត្រ",
      `
Subject / Issuer|Distinguished names (CN, O, OU, C...).|ឈ្មោះ។
Serial number|Unique per issuer; at least 64 random bits (CA/B Forum).|មិនស្ទួនក្នុងមួយអ្នកចេញ។
Validity|notBefore / notAfter; public TLS certificates are limited to 398 days (and shrinking).|ថ្ងៃចាប់ផ្ដើម និងផុតកំណត់។
Subject Alternative Name|DNS names / IPs the certificate is valid for; browsers ignore CN.|ឈ្មោះ DNS / IP។
Basic Constraints|cA flag and path length: whether it may issue certificates.|សិទ្ធិចេញវិញ្ញាបនបត្រ។
Key Usage / EKU|digitalSignature, keyCertSign, serverAuth, clientAuth, codeSigning.|គោលបំណងប្រើប្រាស់។`,
    ),
    sec(
      "formats",
      "File formats",
      "ទម្រង់ឯកសារ",
      `
PEM|Base64 DER between BEGIN / END lines (.pem .crt .key).|Base64 DER។
DER|Binary ASN.1 (.der .cer).|ASN.1 ប្រព័ន្ធគោលពីរ។
PKCS#8|Private key container (BEGIN PRIVATE KEY); PKCS#1 is RSA only.|ធុងកូនសោឯកជន។
PKCS#12 / PFX|Key + certificate chain protected by a password (.p12 .pfx).|កូនសោ + chain ការពារដោយពាក្យសម្ងាត់។
JKS|Legacy Java keystore; prefer PKCS#12.|ចាស់ ជ្រើស PKCS#12។`,
    ),
    sec(
      "trust",
      "Trust and revocation",
      "ទំនុកចិត្ត និងការដកហូត",
      `
Chain of trust|Leaf, intermediate(s), root in the trust store.|leaf, intermediate, root។
Revocation|CRL, OCSP (and OCSP stapling); short-lived certificates reduce the need.|CRL, OCSP។
Certificate Transparency|Public logs reveal mis-issued certificates.|កំណត់ហេតុសាធារណៈ។`,
    ),
  ),
  "jwt-security-reference": topic(
    "A JSON Web Token carries signed claims. Security depends on correct verification: algorithm allow-list, issuer, audience, expiry and key handling.",
    "JSON Web Token ផ្ទុក claim ដែលបានចុះហត្ថលេខា។ សុវត្ថិភាពពឹងលើការផ្ទៀងផ្ទាត់ត្រឹមត្រូវ៖ បញ្ជីអនុញ្ញាតក្បួន issuer audience exp និងការគ្រប់គ្រងកូនសោ។",
    sec(
      "pitfalls",
      "Pitfalls",
      "ចំណុចត្រូវប្រយ័ត្ន",
      `
alg=none|Never accept unsigned tokens; pin the allowed algorithms server-side.|កុំទទួល token គ្មានហត្ថលេខា។
Algorithm confusion|An RS256 public key must not be accepted as an HS256 secret.|កូនសោសាធារណៈ RS256 មិនត្រូវទទួលជា secret HS256។
Weak HMAC secrets|HS256 needs 256 random bits; short secrets are brute-forced offline.|secret HS256 ត្រូវការ 256 bit ចៃដន្យ។
Missing checks|Validate iss, aud, exp, nbf and (for ID tokens) nonce.|ផ្ទៀងផ្ទាត់ iss aud exp nbf។
Sensitive data|The payload is only Base64url, not encrypted: do not put secrets in it (use JWE).|payload មិនត្រូវបានអ៊ិនគ្រីបទេ។
Lifetime|Short access tokens (5-15 min) with rotating refresh tokens.|access token រយៈពេលខ្លី។
Storage|Prefer HttpOnly, Secure, SameSite cookies over localStorage.|ប្រើ cookie HttpOnly។`,
    ),
    sec(
      "algorithms",
      "Algorithms",
      "ក្បួន",
      `
HS256 / HS384 / HS512|HMAC with a shared secret.|HMAC ជាមួយ secret រួម។
RS256 / PS256|RSA signatures (prefer PS256 for new systems).|ហត្ថលេខា RSA។
ES256 / ES384|ECDSA P-256 / P-384.|ECDSA។
EdDSA|Ed25519 (RFC 8037).|Ed25519។`,
    ),
  ),
  "otp-authentication-reference": topic(
    "One-time passwords add a second factor. HOTP (RFC 4226) is counter based, TOTP (RFC 6238) is time based (30 s steps).",
    "ពាក្យសម្ងាត់ប្រើម្ដងបន្ថែមកត្តាទីពីរ។ HOTP (RFC 4226) ផ្អែកលើ counter, TOTP (RFC 6238) ផ្អែកលើពេលវេលា (30 វិនាទី)។",
    sec(
      "algorithm",
      "Algorithm",
      "ក្បួន",
      `
HOTP|HMAC-SHA1(secret, 8-byte counter), dynamic truncation, modulo 10^digits.|HMAC-SHA1(secret, counter)។
TOTP|HOTP with counter = floor((time - T0) / step).|counter = floor((time - T0) / step)។
Secret|At least 128 bits (160 recommended), Base32 for authenticator apps.|យ៉ាងតិច 128 bit, Base32។
Digits / period|6 digits and 30 s are the interoperable defaults.|លំនាំដើម 6 digit 30 វិនាទី។
otpauth URI|otpauth://totp/Issuer:account?secret=...&issuer=...&algorithm=SHA1&digits=6&period=30|URI សម្រាប់ QR code។`,
    ),
    sec(
      "server",
      "Server rules",
      "ច្បាប់ម៉ាស៊ីនមេ",
      `
Window|Accept at most +/- 1 step for clock drift.|ទទួលយ៉ាងច្រើន +/- 1 ជំហាន។
Replay|Reject a code already used for that time step.|បដិសេធកូដដែលបានប្រើ។
Rate limit|Lock or delay after a few failed attempts (6 digits are guessable).|កំណត់អត្រាព្យាយាម។
Store secrets encrypted|Treat TOTP secrets like passwords; provide recovery codes.|រក្សាទុក secret អ៊ិនគ្រីប។
Phishing|OTP does not stop real-time phishing; WebAuthn / passkeys do.|passkey ការពារបាន។`,
    ),
  ),
  "post-quantum-cryptography-reference": topic(
    "Large quantum computers would break RSA, ECC and DH (Shor) and halve symmetric strength (Grover). NIST standardized post-quantum algorithms in 2024.",
    "កុំព្យូទ័រ quantum ធំអាចបំបែក RSA, ECC និង DH (Shor) និងកាត់បន្ថយសុវត្ថិភាព symmetric ពាក់កណ្ដាល (Grover)។ NIST បានកំណត់ស្តង់ដារក្នុងឆ្នាំ 2024។",
    sec(
      "standards",
      "Standards",
      "ស្តង់ដារ",
      `
ML-KEM (FIPS 203)|Key encapsulation from CRYSTALS-Kyber: 512 / 768 / 1024; ML-KEM-768 is the common default.|ML-KEM-768 ជាលំនាំដើម។
ML-DSA (FIPS 204)|Signatures from CRYSTALS-Dilithium: 44 / 65 / 87.|ហត្ថលេខា Dilithium។
SLH-DSA (FIPS 205)|Stateless hash-based signatures (SPHINCS+): small keys, large signatures.|ហត្ថលេខាផ្អែក hash។
FN-DSA (Falcon)|Compact lattice signatures, standard in preparation.|កំពុងរៀបចំ។
HQC|Code-based KEM selected in 2025 as a backup.|ជម្រើសបម្រុង។`,
    ),
    sec(
      "migration",
      "Migration",
      "ការផ្លាស់ប្ដូរ",
      `
Harvest now, decrypt later|Recorded traffic can be decrypted later: protect long-lived secrets now.|ការអ៊ិនគ្រីបត្រូវការពារឥឡូវនេះ។
Hybrid key exchange|X25519 + ML-KEM-768 (already in Chrome, Cloudflare, Signal).|X25519 + ML-KEM-768។
Symmetric|AES-256 and SHA-384+ remain fine.|AES-256 នៅតែល្អ។
Sizes|ML-KEM-768 public key 1184 B, ciphertext 1088 B; ML-DSA-65 signature 3309 B.|ទំហំធំជាង ECC។
Inventory|Find every RSA / ECC use and plan crypto agility.|រកមើលការប្រើ RSA / ECC ទាំងអស់។`,
    ),
  ),
  "cryptography-best-practices": topic(
    "Use standard, reviewed algorithms through well-maintained libraries, keep keys secret, and plan for rotation and failure.",
    "ប្រើក្បួនដោះស្រាយស្តង់ដារដែលបានត្រួតពិនិត្យតាមបណ្ណាល័យដែលថែទាំល្អ រក្សាកូនសោជាសម្ងាត់ និងរៀបចំផែនការផ្លាស់ប្ដូរ។",
    sec(
      "defaults",
      "Safe defaults",
      "លំនាំដើមមានសុវត្ថិភាព",
      `
Encryption|AES-256-GCM or ChaCha20-Poly1305 with a unique random nonce.|AES-256-GCM ឬ ChaCha20-Poly1305។
Hashing|SHA-256 / SHA-3 / BLAKE3 for integrity; Argon2id for passwords.|SHA-256 / Argon2id។
Signatures|Ed25519 or ECDSA P-256; RSA-PSS 3072 where RSA is required.|Ed25519 ឬ ECDSA P-256។
Key exchange|X25519 (hybrid with ML-KEM for long-term secrets).|X25519។
Randomness|Only the operating system CSPRNG: crypto.getRandomValues, /dev/urandom, secrets.|ប្រើ CSPRNG ប៉ុណ្ណោះ។`,
    ),
    sec(
      "keys",
      "Key management",
      "ការគ្រប់គ្រងកូនសោ",
      `
Never hard-code keys|Use environment secrets, a KMS or an HSM.|កុំសរសេរកូនសោក្នុងកូដ។
Rotate|Rotate keys on a schedule and after any suspected exposure; keep a key id.|ផ្លាស់ប្ដូរកូនសោតាមកាលវិភាគ។
Separate keys per purpose|Derive subkeys with HKDF; do not reuse a key for encryption and signing.|កូនសោផ្សេងគ្នាសម្រាប់គោលបំណងផ្សេង។
Least exposure|Do not log keys, passwords or tokens; wipe buffers when you can.|កុំកត់ត្រាកូនសោ។
Backup|Back up keys encrypted, test restores.|បម្រុងទុកកូនសោអ៊ិនគ្រីប។`,
    ),
    sec(
      "avoid",
      "Avoid",
      "ជៀសវាង",
      `
Custom crypto|Do not design your own algorithms or protocols.|កុំបង្កើតក្បួនខ្លួនឯង។
Broken primitives|MD5, SHA-1, DES, 3DES, RC4, ECB, RSA-1024, PKCS#1 v1.5 encryption.|MD5, SHA-1, DES, RC4, ECB។
Unauthenticated encryption|Always authenticate ciphertext.|ផ្ទៀងផ្ទាត់ ciphertext ជានិច្ច។
Timing leaks|Compare secrets in constant time.|ប្រៀបធៀប constant-time។
Trusting input|Validate lengths, formats and limits before decrypting or parsing.|ផ្ទៀងផ្ទាត់ធាតុបញ្ចូល។`,
    ),
  ),
};
