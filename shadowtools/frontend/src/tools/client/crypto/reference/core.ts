import { sec, topic, type Topic } from "./data";

export const CORE_TOPICS: Record<string, Topic> = {
  "encryption-reference": topic(
    "Encryption turns readable data into ciphertext that only the holder of the key can read. Modern code uses authenticated encryption (AEAD) so tampering is detected.",
    "ការអ៊ិនគ្រីបបំប្លែងទិន្នន័យអាចអានបានទៅជា ciphertext ដែលមានតែអ្នកកាន់កូនសោអាចអានបាន។ កូដសម័យទំនើបប្រើ authenticated encryption (AEAD) ដើម្បីរកឃើញការកែប្រែ។",
    sec(
      "concepts",
      "Core concepts",
      "គោលគំនិតសំខាន់",
      `
Plaintext / ciphertext|Readable input and its encrypted output.|ទិន្នន័យអាចអាន និងលទ្ធផលអ៊ិនគ្រីប។
Key|The secret that controls encryption; security must rest on the key, not on hiding the algorithm (Kerckhoffs).|ចំណេះសម្ងាត់ដែលគ្រប់គ្រងការអ៊ិនគ្រីប សុវត្ថិភាពពឹងលើកូនសោ មិនមែនលើការលាក់ក្បួនដោះស្រាយទេ។
Symmetric|One shared key encrypts and decrypts (AES, ChaCha20).|កូនសោរួមតែមួយសម្រាប់អ៊ិនគ្រីប និងឌិគ្រីប។|AES-256-GCM
Asymmetric|A public key encrypts or verifies, a private key decrypts or signs (RSA, ECC).|កូនសោសាធារណៈអ៊ិនគ្រីប ឬផ្ទៀងផ្ទាត់ កូនសោឯកជនឌិគ្រីប ឬចុះហត្ថលេខា។|RSA-OAEP
AEAD|Authenticated Encryption with Associated Data: confidentiality plus integrity in one step.|អ៊ិនគ្រីបបញ្ចូលការផ្ទៀងផ្ទាត់ភាពត្រឹមត្រូវ។|AES-GCM, ChaCha20-Poly1305
Hybrid encryption|Encrypt data with a random symmetric key, then wrap that key with a public key.|អ៊ិនគ្រីបទិន្នន័យដោយកូនសោ symmetric ចៃដន្យ រួចរុំកូនសោនោះដោយកូនសោសាធារណៈ។`,
    ),
    sec(
      "rules",
      "Rules that prevent most failures",
      "ច្បាប់ដែលការពារបញ្ហាភាគច្រើន",
      `
Use AEAD|Prefer AES-256-GCM or ChaCha20-Poly1305; avoid unauthenticated CBC / CTR / ECB.|ប្រើ AEAD ជាអាទិភាព។
Never reuse a nonce|With the same key a repeated GCM / ChaCha nonce can reveal plaintext and break authentication.|កុំប្រើ nonce ដដែលឡើងវិញជាមួយកូនសោដដែល។
Random keys from a CSPRNG|Keys come from crypto.getRandomValues or a KDF, never from Math.random or a plain password.|កូនសោត្រូវមកពី CSPRNG ឬ KDF។
Derive keys from passwords with a KDF|Argon2id, scrypt or PBKDF2 with a random salt.|បង្កើតកូនសោពីពាក្យសម្ងាត់ដោយ KDF។
Do not invent algorithms|Use reviewed libraries and standard constructions.|កុំបង្កើតក្បួនដោះស្រាយខ្លួនឯង។`,
    ),
  ),
  "hashing-reference": topic(
    "A hash function maps any input to a fixed-size digest. Good hashes are one-way, collision resistant and avalanche on tiny input changes. Hashes are not encryption and fast hashes are wrong for passwords.",
    "hash function ផ្លាស់ប្ដូរទិន្នន័យណាមួយទៅជា digest ទំហំថេរ។ hash ល្អមិនអាចត្រឡប់វិញ ប្រឆាំងការប៉ះទង្គិច និងផ្លាស់ប្ដូរខ្លាំងពេលបញ្ចូលប្ដូរបន្តិច។ hash មិនមែនជាការអ៊ិនគ្រីបទេ ហើយ hash លឿនមិនសមសម្រាប់ពាក្យសម្ងាត់។",
    sec(
      "properties",
      "Properties",
      "លក្ខណៈ",
      `
Preimage resistance|Given a digest it is infeasible to find any input that produces it.|ពិបាករកទិន្នន័យដើមពី digest។
Second-preimage resistance|Given one input it is infeasible to find a different input with the same digest.|ពិបាករកទិន្នន័យផ្សេងដែលមាន digest ដូចគ្នា។
Collision resistance|Infeasible to find any two inputs with the same digest (about 2^(n/2) work by the birthday bound).|ពិបាករកទិន្នន័យពីរដែលមាន digest ដូចគ្នា។
Avalanche effect|Flipping one input bit changes about half the output bits.|ប្ដូរ bit មួយ ផ្លាស់ប្ដូរប្រហែលពាក់កណ្ដាលនៃលទ្ធផល។`,
    ),
    sec(
      "choosing",
      "Choosing a hash",
      "ការជ្រើសរើស hash",
      `
Integrity / fingerprints|SHA-256, SHA-512, SHA3-256, BLAKE2 or BLAKE3.|SHA-256, SHA-512, SHA3-256, BLAKE2 ឬ BLAKE3។
Keyed authentication|HMAC or KMAC, never hash(key + message).|ប្រើ HMAC ឬ KMAC មិនមែន hash(key + message) ទេ។
Passwords|Argon2id, scrypt, bcrypt or PBKDF2, never SHA-256 alone.|ពាក្យសម្ងាត់៖ Argon2id, scrypt, bcrypt ឬ PBKDF2។
Broken|MD2, MD4, MD5 and SHA-1 have practical collisions: compatibility and checksums only.|MD2, MD4, MD5 និង SHA-1 ខូច៖ សម្រាប់ភាពឆបគ្នាតែប៉ុណ្ណោះ។
Length extension|MD5, SHA-1 and SHA-2 (except truncated variants) allow length extension; SHA-3 and BLAKE do not.|MD5, SHA-1, SHA-2 ងាយរងការបន្ថែមប្រវែង។`,
    ),
  ),
  "symmetric-encryption-reference": topic(
    "Symmetric ciphers use one shared secret key. They are fast and used for bulk data. The hard parts are key distribution and nonce management.",
    "symmetric cipher ប្រើកូនសោសម្ងាត់រួមតែមួយ។ លឿន និងសមស្របសម្រាប់ទិន្នន័យច្រើន។ ចំណុចពិបាកគឺការចែកចាយកូនសោ និងការគ្រប់គ្រង nonce។",
    sec(
      "ciphers",
      "Ciphers",
      "ស៊ីហ្វើរ (Cipher)",
      `
AES|128-bit block, 128/192/256-bit keys; the standard (FIPS 197).|block 128 bit កូនសោ 128/192/256 bit។|AES-256-GCM
ChaCha20-Poly1305|Stream cipher + MAC (RFC 8439); fast without AES hardware.|stream cipher + MAC លឿនពេលគ្មាន AES hardware។
Camellia / SM4 / Serpent / Twofish|Alternative 128-bit block ciphers (Camellia: Japan / EU, SM4: China, Serpent and Twofish: AES finalists).|block cipher ជំនួស។
3DES / DES / Blowfish|64-bit blocks: legacy, Sweet32 attacks; DES key is only 56 bits.|block 64 bit៖ ចាស់ DES មានកូនសោ 56 bit ប៉ុណ្ណោះ។
RC4|Biased keystream, prohibited in TLS (RFC 7465): never use.|keystream លំអៀង ហាមប្រើ។`,
    ),
    sec(
      "modes",
      "Modes",
      "របៀប",
      `
GCM|Counter mode + GHASH authentication; 96-bit nonce; fast and parallel.|CTR + GHASH ។
CBC|Needs a random IV and PKCS#7 padding; add a MAC; padding-oracle risk.|ត្រូវការ IV ចៃដន្យ និង padding។
CTR|Turns a block cipher into a stream cipher; no authentication.|មិនមានការផ្ទៀងផ្ទាត់។
ECB|Identical blocks give identical ciphertext: never use for data.|block ដូចគ្នាផ្ដល់ ciphertext ដូចគ្នា កុំប្រើ។
SIV|Misuse-resistant deterministic AEAD (RFC 5297).|AEAD ទប់ទល់ការប្រើខុស។`,
    ),
  ),
  "asymmetric-encryption-reference": topic(
    "Asymmetric (public-key) cryptography uses a key pair. It solves key distribution but is slow and size-limited, so it is used to exchange keys and sign, not to encrypt bulk data.",
    "public-key cryptography ប្រើគូកូនសោ។ វាដោះស្រាយការចែកចាយកូនសោ ប៉ុន្តែយឺត និងមានដែនកំណត់ទំហំ ដូច្នេះប្រើសម្រាប់ផ្លាស់ប្ដូរកូនសោ និងចុះហត្ថលេខា។",
    sec(
      "systems",
      "Systems",
      "ប្រព័ន្ធ",
      `
RSA|Encryption (OAEP) and signatures (PSS); security from factoring; use 2048 bits minimum, 3072 for new systems.|ការអ៊ិនគ្រីប (OAEP) និងហត្ថលេខា (PSS) យ៉ាងតិច 2048 bit។
Elliptic curves|ECDSA, ECDH over P-256 / P-384 / P-521 / secp256k1; much smaller keys than RSA.|ECDSA, ECDH កូនសោតូចជាង RSA។
Ed25519 / Ed448|Fast, deterministic modern signatures (RFC 8032).|ហត្ថលេខាទំនើប លឿន។
X25519 / X448|Modern Diffie-Hellman key agreement (RFC 7748).|ការព្រមព្រៀងកូនសោ Diffie-Hellman ទំនើប។
ElGamal / DSA|Classical discrete-log schemes, mostly legacy or educational today.|ចាស់ ឬសម្រាប់ការសិក្សា។
ML-KEM / ML-DSA|Post-quantum standards that replace RSA / ECC against quantum attackers.|ស្តង់ដារក្រោយ quantum។`,
    ),
    sec(
      "guidance",
      "Guidance",
      "ការណែនាំ",
      `
Prefer hybrid encryption|ECIES / HPKE or RSA-OAEP to wrap a random AES key.|ប្រើ hybrid encryption។
Avoid RSA PKCS#1 v1.5 encryption|Bleichenbacher padding-oracle attacks; use OAEP.|ប្រើ OAEP ជំនួស។
Authenticate public keys|Use certificates or verified fingerprints, or key exchange is open to man-in-the-middle.|ផ្ទៀងផ្ទាត់កូនសោសាធារណៈដោយវិញ្ញាបនបត្រ ឬ fingerprint។`,
    ),
  ),
  "aes-reference": topic(
    "AES (Rijndael, FIPS 197) is a 128-bit block cipher with 128, 192 or 256-bit keys and 10, 12 or 14 rounds. It is secure and fast in hardware (AES-NI).",
    "AES (Rijndael, FIPS 197) គឺជា block cipher 128 bit ដែលមានកូនសោ 128, 192 ឬ 256 bit និង 10, 12 ឬ 14 round។ សុវត្ថិភាព និងលឿនក្នុង hardware (AES-NI)។",
    sec(
      "parameters",
      "Parameters",
      "ប៉ារ៉ាម៉ែត្រ",
      `
AES-128|16-byte key, 10 rounds; adequate (128-bit security).|កូនសោ 16 byte, 10 round។
AES-192|24-byte key, 12 rounds; rarely used.|កូនសោ 24 byte, 12 round។
AES-256|32-byte key, 14 rounds; recommended for long-term and post-quantum margin (Grover halves it to 128).|កូនសោ 32 byte, 14 round។
Block size|Always 16 bytes, so IVs and CBC blocks are 16 bytes.|ទំហំ block គឺ 16 byte ជានិច្ច។`,
    ),
    sec(
      "modes",
      "Modes in practice",
      "របៀបក្នុងការអនុវត្ត",
      `
GCM|12-byte nonce, 16-byte tag; unique nonce per key (random is safe up to about 2^32 messages).|nonce 12 byte, tag 16 byte។
CBC|16-byte random IV, PKCS#7 padding, add HMAC (encrypt-then-MAC).|IV 16 byte ចៃដន្យ។
CTR|16-byte counter block; never repeat counters; no authentication.|កុំឱ្យ counter ជាន់គ្នា។
CCM|Authenticated; 7-13 byte nonce (RFC 3610 / SP 800-38C).|AEAD។
SIV / GCM-SIV|Nonce-misuse resistant.|ទប់ទល់ការប្រើ nonce ខុស។
Key wrap|AES-KW (RFC 3394) protects keys with keys.|AES-KW ការពារកូនសោ។`,
    ),
  ),
  "rsa-reference": topic(
    "RSA relies on the difficulty of factoring n = p * q. Public key (n, e), private key d. It is used for key transport (OAEP) and signatures (PSS, PKCS#1 v1.5).",
    "RSA ពឹងលើភាពពិបាកក្នុងការដាក់កត្តា n = p * q។ កូនសោសាធារណៈ (n, e) កូនសោឯកជន d។ ប្រើសម្រាប់ដឹកជញ្ជូនកូនសោ (OAEP) និងហត្ថលេខា (PSS, PKCS#1 v1.5)។",
    sec(
      "sizes",
      "Key sizes (NIST SP 800-57)",
      "ទំហំកូនសោ",
      `
1024 bits|About 80-bit security: broken or disallowed.|សុវត្ថិភាពប្រហែល 80 bit មិនអនុញ្ញាត។
2048 bits|About 112-bit security: minimum today.|ប្រហែល 112 bit ទាបបំផុតសព្វថ្ងៃ។
3072 bits|About 128-bit security: recommended for new systems.|ប្រហែល 128 bit ណែនាំសម្រាប់ប្រព័ន្ធថ្មី។
4096 bits|Slower; modest gain over 3072.|យឺតជាង។
Exponent e|65537 (0x10001) is the standard; avoid e = 3.|e = 65537 ជាស្តង់ដារ។`,
    ),
    sec(
      "schemes",
      "Padding schemes",
      "ក្បួន padding",
      `
RSA-OAEP|Randomized encryption padding; use SHA-256 with MGF1-SHA-256.|ប្រើ OAEP ជាមួយ SHA-256។
RSA PKCS#1 v1.5 encryption|Legacy; vulnerable to padding-oracle attacks.|ចាស់ ងាយរងការវាយប្រហារ។
RSASSA-PSS|Preferred signature scheme with random salt.|ហត្ថលេខាដែលគួរប្រើ។
RSASSA-PKCS1-v1_5|Deterministic signatures, still secure and widely compatible.|ហត្ថលេខា deterministic ឆបគ្នាទូលំទូលាយ។
Message limit|OAEP-SHA256 with 2048-bit key encrypts at most 190 bytes.|OAEP-SHA256 ជាមួយ 2048 bit អ៊ិនគ្រីបបានអតិបរមា 190 byte។`,
    ),
  ),
  "ecc-reference": topic(
    "Elliptic-curve cryptography gives the same security as RSA with much smaller keys: a 256-bit curve is about 128-bit security, comparable to RSA-3072.",
    "elliptic-curve cryptography ផ្ដល់សុវត្ថិភាពដូច RSA ដោយកូនសោតូចជាងច្រើន៖ curve 256 bit ប្រហែល 128 bit សុវត្ថិភាព ប្រៀបនឹង RSA-3072។",
    sec(
      "curves",
      "Curves",
      "ខ្សែកោង (Curves)",
      `
P-256 (secp256r1)|NIST curve; ECDSA / ECDH; ubiquitous (TLS, WebCrypto).|curve NIST ប្រើទូលំទូលាយ។
P-384 / P-521|Higher security levels (192 / 256-bit).|កម្រិតសុវត្ថិភាពខ្ពស់ជាង។
secp256k1|Bitcoin / Ethereum curve.|curve របស់ Bitcoin / Ethereum។
Curve25519|X25519 key agreement and Ed25519 signatures; designed for safe, fast implementations.|X25519 និង Ed25519។
Curve448|X448 and Ed448 for a ~224-bit security level.|X448 និង Ed448។`,
    ),
    sec(
      "pitfalls",
      "Pitfalls",
      "ចំណុចត្រូវប្រយ័ត្ន",
      `
ECDSA nonce reuse|Reusing or biasing the per-signature nonce leaks the private key; Ed25519 is deterministic.|ការប្រើ nonce ដដែលលេចកូនសោឯកជន។
Validate public keys|Reject points not on the curve (invalid-curve attack).|ត្រូវផ្ទៀងផ្ទាត់ចំណុចលើ curve។
Use libraries|Never write your own curve arithmetic.|កុំសរសេរគណិតវិទ្យា curve ខ្លួនឯង។`,
    ),
  ),
  "chacha20-reference": topic(
    "ChaCha20 is a 256-bit stream cipher (RFC 8439) paired with the Poly1305 MAC. It is fast in software and constant-time without special hardware.",
    "ChaCha20 គឺជា stream cipher 256 bit (RFC 8439) ដែលភ្ជាប់ជាមួយ Poly1305 MAC។ លឿនក្នុង software និង constant-time។",
    sec(
      "variants",
      "Variants",
      "ប្រភេទ",
      `
ChaCha20|32-byte key, 12-byte nonce, 32-bit counter; encryption only.|កូនសោ 32 byte nonce 12 byte។
ChaCha20-Poly1305|AEAD with a 16-byte tag (RFC 8439); used in TLS 1.3, WireGuard, SSH.|AEAD tag 16 byte ប្រើក្នុង TLS 1.3។
XChaCha20-Poly1305|24-byte nonce makes random nonces safe for huge message counts.|nonce 24 byte សុវត្ថិភាពសម្រាប់ nonce ចៃដន្យ។
Poly1305|One-time authenticator: the key must never be reused across messages.|key មិនត្រូវប្រើឡើងវិញទេ។`,
    ),
    sec(
      "usage",
      "Usage notes",
      "កំណត់ចំណាំ",
      `
Nonce|Never repeat a nonce with the same key.|កុំប្រើ nonce ដដែលជាមួយកូនសោដដែល។
Counter limit|The 32-bit block counter limits one message to 256 GiB.|ទំហំសារអតិបរមា 256 GiB។`,
    ),
  ),
  "sha-reference": topic(
    "The SHA family: SHA-1, SHA-2 (SHA-224/256/384/512, SHA-512/t) and SHA-3 (Keccak sponge, plus SHAKE extendable output).",
    "ក្រុម SHA៖ SHA-1, SHA-2 (SHA-224/256/384/512, SHA-512/t) និង SHA-3 (Keccak sponge និង SHAKE)។",
    sec(
      "family",
      "Members",
      "សមាជិក",
      `
SHA-1|160-bit digest; collisions found (SHAttered 2017): legacy only.|digest 160 bit រកឃើញការប៉ះទង្គិច។
SHA-256 / SHA-224|32-bit word SHA-2; 256 / 224-bit digests; default choice.|ជម្រើសលំនាំដើម។
SHA-512 / SHA-384|64-bit word SHA-2; often faster than SHA-256 on 64-bit CPUs.|លឿនជាងលើ CPU 64 bit។
SHA-512/256|SHA-512 truncated with its own IV; resists length extension.|ទប់ទល់ការបន្ថែមប្រវែង។
SHA3-256 / 512|Keccak sponge (FIPS 202); no length extension; different design from SHA-2.|Keccak sponge។
SHAKE128 / SHAKE256|Extendable-output functions: choose any output length.|ជ្រើសប្រវែងលទ្ធផលបាន។
Keccak-256|Original Keccak padding (not NIST SHA-3), used by Ethereum.|ប្រើដោយ Ethereum។`,
    ),
    sec(
      "sizes",
      "Digest sizes",
      "ទំហំ digest",
      `
SHA-1|20 bytes / 40 hex characters.|20 បៃ / តួអក្សរ hex 40។
SHA-224|28 bytes / 56 hex characters.|28 បៃ / តួអក្សរ hex 56។
SHA-256|32 bytes / 64 hex characters.|32 បៃ / តួអក្សរ hex 64។
SHA-384|48 bytes / 96 hex characters.|48 បៃ / តួអក្សរ hex 96។
SHA-512|64 bytes / 128 hex characters.|64 បៃ / តួអក្សរ hex 128។`,
    ),
  ),
  "hmac-reference": topic(
    "HMAC (RFC 2104) turns a hash into a keyed message authentication code: HMAC(K, m) = H((K xor opad) || H((K xor ipad) || m)). It proves a message came from a key holder and was not altered.",
    "HMAC (RFC 2104) បំប្លែង hash ទៅជា message authentication code ដែលមានកូនសោ។ វាបញ្ជាក់ថាសារមកពីអ្នកកាន់កូនសោ និងមិនត្រូវបានកែប្រែ។",
    sec(
      "practice",
      "Practice",
      "ការអនុវត្ត",
      `
Key length|Use at least the hash output size (32 bytes for HMAC-SHA256); longer keys are hashed down, shorter ones padded.|ប្រើយ៉ាងតិចប្រវែងលទ្ធផល hash។
Constant-time compare|Compare tags with a constant-time function to avoid timing leaks.|ប្រៀបធៀប tag ដោយ constant-time។
HMAC-SHA1 / MD5|Still unbroken as MACs, but avoid in new designs.|នៅមិនទាន់ខូចជា MAC ប៉ុន្តែគួរជៀសវាង។
Not encryption|HMAC proves integrity and authenticity, it does not hide the message.|HMAC មិនលាក់សារទេ។
Webhooks and APIs|Sign timestamp + body and reject old timestamps to stop replays.|ចុះហត្ថលេខា timestamp + body។
Alternatives|KMAC (SHA-3), Poly1305, AES-CMAC, BLAKE2 / BLAKE3 keyed modes.|KMAC, Poly1305, AES-CMAC។`,
    ),
  ),
};
