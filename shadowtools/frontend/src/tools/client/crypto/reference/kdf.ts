import { sec, topic, type Topic } from "./data";

export const KDF_TOPICS: Record<string, Topic> = {
  "bcrypt-reference": topic(
    "bcrypt is an adaptive password hash based on Blowfish. Format: $2b$<cost>$<22-char salt><31-char hash>. Cost is a power of two (cost 12 = 4096 rounds).",
    "bcrypt គឺជា password hash ដែលអាចកែសម្រួលបាន ផ្អែកលើ Blowfish។ ទម្រង់៖ $2b$<cost>$<salt 22><hash 31>។ cost ជាស្វ័យគុណនៃ 2។",
    sec(
      "facts",
      "Facts",
      "ការពិត",
      `
Cost factor|Choose 12 or more; tune so one hash takes about 250-500 ms on your server.|ជ្រើស 12 ឬច្រើនជាងនេះ។
72-byte limit|Only the first 72 bytes of the password are used; pre-hash long passwords carefully (Base64 of SHA-256) or use Argon2.|ប្រើតែ 72 byte ដំបូង។
Salt|128-bit random salt is generated per hash and stored in the string.|salt 128 bit ចៃដន្យ។
NUL bytes|Passwords containing NUL are truncated by some libraries.|ពាក្យសម្ងាត់មាន NUL ត្រូវបានកាត់។
Versions|$2a$, $2b$, $2y$ differ only in old bug fixes; $2b$ is current.|$2b$ ជាបច្ចុប្បន្ន។
Memory hardness|bcrypt uses only 4 KiB of memory, so GPUs attack it better than Argon2.|ប្រើអង្គចងចាំតិច។`,
    ),
  ),
  "scrypt-reference": topic(
    "scrypt (RFC 7914) is a memory-hard KDF: cost N (power of two), block size r, parallelism p. Memory needed is about 128 * N * r bytes.",
    "scrypt (RFC 7914) គឺជា KDF ដែលត្រូវការអង្គចងចាំច្រើន៖ N, r, p។ អង្គចងចាំប្រហែល 128 * N * r byte។",
    sec(
      "parameters",
      "Parameters",
      "ប៉ារ៉ាម៉ែត្រ",
      `
N|CPU / memory cost, power of two; 2^17 (131072) is a common interactive choice.|ថ្លៃ CPU / អង្គចងចាំ។
r|Block size, usually 8.|ទំហំ block ជាទូទៅ 8។
p|Parallelism, usually 1.|ភាពស្របគ្នា ជាទូទៅ 1។
Memory example|N = 2^17, r = 8 uses 128 MiB.|N = 2^17, r = 8 ប្រើ 128 MiB។
Output|dkLen of 32 bytes for a key; store N, r, p and salt with the hash.|ទុក N, r, p និង salt ជាមួយ hash។
Versus Argon2id|Both are good; Argon2id is the current first choice, scrypt is widely available.|Argon2id ជាជម្រើសដំបូង។`,
    ),
  ),
  "argon2-reference": topic(
    "Argon2 (RFC 9106) won the Password Hashing Competition. Variants: Argon2d (data-dependent), Argon2i (data-independent), Argon2id (hybrid, recommended).",
    "Argon2 (RFC 9106) ឈ្នះការប្រកួត Password Hashing Competition។ ប្រភេទ៖ Argon2d, Argon2i, Argon2id (ណែនាំ)។",
    sec(
      "parameters",
      "Parameters",
      "ប៉ារ៉ាម៉ែត្រ",
      `
m (memory)|Memory in KiB; OWASP minimum 19 MiB with t = 2, or 46 MiB with t = 1.|អង្គចងចាំជា KiB។
t (iterations)|Number of passes over memory.|ចំនួនដងឆ្លងកាត់។
p (parallelism)|Lanes; 1 is common for servers.|ចំនួន lane។
Salt|At least 16 random bytes.|យ៉ាងតិច 16 byte ចៃដន្យ។
Tag length|32 bytes is typical.|ជាទូទៅ 32 byte។
Format|$argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>|ទម្រង់ PHC។`,
    ),
    sec(
      "choice",
      "Which variant",
      "ជ្រើសប្រភេទណា",
      `
Argon2id|Default for password hashing and key derivation.|លំនាំដើម។
Argon2i|Side-channel focused; mostly superseded by Argon2id.|ជំនួសដោយ Argon2id។
Argon2d|Fastest, GPU resistant, but leaks via side channels: only where attackers cannot observe timing (cryptocurrencies).|លឿនបំផុត ប៉ុន្តែមានហានិភ័យ side-channel។`,
    ),
  ),
  "pbkdf2-reference": topic(
    "PBKDF2 (RFC 8018, SP 800-132) derives a key by iterating an HMAC. It is FIPS approved but not memory hard, so use high iteration counts.",
    "PBKDF2 (RFC 8018) បង្កើតកូនសោដោយធ្វើ HMAC ជាច្រើនដង។ អនុម័ត FIPS ប៉ុន្តែមិនត្រូវការអង្គចងចាំច្រើន ដូច្នេះត្រូវប្រើចំនួនដងច្រើន។",
    sec(
      "guidance",
      "Guidance (OWASP 2023)",
      "ការណែនាំ",
      `
PBKDF2-HMAC-SHA256|600,000 iterations.|600,000 ដង។
PBKDF2-HMAC-SHA512|210,000 iterations.|210,000 ដង។
PBKDF2-HMAC-SHA1|1,300,000 iterations (legacy).|1,300,000 ដង។
Salt|At least 16 random bytes per password.|យ៉ាងតិច 16 byte។
Output length|Do not request more output than the hash size (extra blocks speed up the attacker disproportionately).|កុំស្នើលទ្ធផលលើសទំហំ hash។
Prefer|Argon2id when you control the platform; PBKDF2 when FIPS compliance is required.|ពេលត្រូវការ FIPS ប្រើ PBKDF2។`,
    ),
  ),
  "hkdf-reference": topic(
    "HKDF (RFC 5869) expands strong key material into several keys: Extract (salted HMAC) then Expand (HMAC chain with an info label). It is not for passwords.",
    "HKDF (RFC 5869) ពង្រីកសម្ភារកូនសោខ្លាំងទៅជាកូនសោច្រើន៖ Extract និង Expand ។ មិនសម្រាប់ពាក្យសម្ងាត់ទេ។",
    sec(
      "steps",
      "Steps",
      "ជំហាន",
      `
Extract|PRK = HMAC(salt, IKM); salt may be empty but a random salt helps.|PRK = HMAC(salt, IKM)។
Expand|Take the first L bytes of concat(T(1), T(2), ...) as OKM. T(0) is empty; T(i) = HMAC(PRK, concat(T(i-1), info, one-byte i)).|យក L បៃដំបូងនៃ concat(T(1), T(2), ...) ជា OKM។ T(0) ទទេ ហើយ T(i) = HMAC(PRK, concat(T(i-1), info, i មួយបៃ))។
info|Context label (for example "app v1 encryption key") giving domain separation.|ស្លាកបរិបទ។
Maximum length|255 * hash length (8160 bytes for SHA-256).|255 * ប្រវែង hash។
Use cases|Derive separate encryption and MAC keys from a DH shared secret (TLS 1.3, Signal).|កូនសោដាច់ដោយឡែកពី shared secret។
Never|Do not use HKDF alone to stretch a low-entropy password.|កុំប្រើជាមួយពាក្យសម្ងាត់ខ្សោយ។`,
    ),
  ),
  "digital-signature-reference": topic(
    "A digital signature proves who created data and that it was not changed. The signer uses a private key, anyone verifies with the public key.",
    "ហត្ថលេខាឌីជីថលបញ្ជាក់អ្នកបង្កើតទិន្នន័យ និងថាទិន្នន័យមិនត្រូវបានកែប្រែ។ អ្នកចុះហត្ថលេខាប្រើកូនសោឯកជន អ្នកផ្ទៀងផ្ទាត់ប្រើកូនសោសាធារណៈ។",
    sec(
      "schemes",
      "Schemes",
      "ក្បួន",
      `
RSA-PSS|Probabilistic RSA signatures; preferred over PKCS#1 v1.5.|ហត្ថលេខា RSA ដែលគួរប្រើ។
RSA PKCS#1 v1.5|Deterministic and everywhere (TLS certs, JWT RS256).|ឆបគ្នាទូលំទូលាយ។
ECDSA|Short signatures; needs a good random nonce per signature.|ត្រូវការ nonce ល្អ។
Ed25519 / Ed448|Deterministic, fast, hard to misuse (EdDSA, RFC 8032).|ពិបាកប្រើខុស។
ML-DSA / SLH-DSA|Post-quantum signatures (FIPS 204 / 205).|ហត្ថលេខាក្រោយ quantum។
DSA|Legacy; removed from FIPS 186-5 for new signatures.|ចាស់។`,
    ),
    sec(
      "rules",
      "Rules",
      "ច្បាប់",
      `
Sign a hash, not raw data|Schemes hash the message first (SHA-256 or stronger).|ចុះហត្ថលេខាលើ hash។
Verify the key|A valid signature only proves the key signed; bind keys to identity with certificates.|ភ្ជាប់កូនសោទៅអត្តសញ្ញាណដោយវិញ្ញាបនបត្រ។
Replay|Include nonces or timestamps inside the signed data.|ដាក់ nonce ឬ timestamp ក្នុងទិន្នន័យ។`,
    ),
  ),
  "key-exchange-reference": topic(
    "Key exchange lets two parties agree on a shared secret over an open channel. Authenticate it, or a man-in-the-middle can sit between you.",
    "key exchange អនុញ្ញាតឱ្យភាគីពីរព្រមព្រៀងលើ shared secret តាមបណ្ដាញបើកចំហ។ ត្រូវផ្ទៀងផ្ទាត់ ឬ man-in-the-middle អាចជ្រៀតជ្រែក។",
    sec(
      "methods",
      "Methods",
      "វិធីសាស្ត្រ",
      `
Diffie-Hellman (finite field)|Use RFC 3526 / RFC 7919 groups, at least 2048 bits.|ប្រើក្រុម RFC 3526 / 7919 យ៉ាងតិច 2048 bit។
ECDH (P-256, P-384)|Elliptic-curve DH; validate peer points.|ផ្ទៀងផ្ទាត់ចំណុចរបស់ peer។
X25519 / X448|Fast, safe-by-design curves (RFC 7748).|ដោយរចនាសម្ព័ន្ធមានសុវត្ថិភាព។
ML-KEM|Post-quantum key encapsulation (FIPS 203); combine with X25519 in hybrid mode.|ការ encapsulation ក្រោយ quantum។
RSA key transport|Encrypt a random key with RSA-OAEP; no forward secrecy.|មិនមាន forward secrecy។`,
    ),
    sec(
      "practice",
      "Practice",
      "ការអនុវត្ត",
      `
Always run the shared secret through a KDF|HKDF with a context label, never use the raw value as a key.|ឆ្លងកាត់ KDF ជានិច្ច។
Ephemeral keys|Fresh key pairs per session give forward secrecy.|កូនសោបណ្ដោះអាសន្នផ្ដល់ forward secrecy។
Authentication|Sign the exchange (certificates, pre-shared keys) to stop MITM.|ចុះហត្ថលេខាលើការផ្លាស់ប្ដូរ។`,
    ),
  ),
  "encryption-modes-reference": topic(
    "A mode of operation turns a block cipher into a way to encrypt arbitrary-length data. The mode matters as much as the cipher.",
    "របៀបប្រតិបត្តិការបំប្លែង block cipher ឱ្យអ៊ិនគ្រីបទិន្នន័យប្រវែងណាក៏បាន។ របៀបសំខាន់ដូច cipher ដែរ។",
    sec(
      "modes",
      "Modes",
      "របៀប",
      `
ECB|Independent blocks, deterministic, leaks patterns. Avoid.|ជៀសវាង។
CBC|Chains blocks with a random IV; needs padding; no integrity.|ត្រូវការ IV និង padding។
CFB / OFB|Stream-like modes; no integrity.|គ្មានភាពត្រឹមត្រូវ។
CTR|Counter keystream; parallel; needs unique counters.|ត្រូវការ counter មិនជាន់។
GCM|CTR + GHASH authentication; the usual AEAD choice.|ជម្រើស AEAD ធម្មតា។
CCM|CTR + CBC-MAC; two passes; popular in constrained devices.|ប្រើក្នុងឧបករណ៍តូច។
SIV / GCM-SIV|Nonce-misuse resistant AEAD.|ទប់ទល់ការប្រើ nonce ខុស។
XTS|Disk encryption (no authentication, tweakable).|ការអ៊ិនគ្រីបថាស។`,
    ),
    sec(
      "rules",
      "Selection rules",
      "ច្បាប់ជ្រើសរើស",
      `
Default|AES-GCM or ChaCha20-Poly1305.|AES-GCM ឬ ChaCha20-Poly1305។
If you need CBC / CTR|Add HMAC and verify before decrypting (encrypt-then-MAC).|បន្ថែម HMAC។
Deterministic encryption|Use AES-SIV only when equal plaintexts must give equal ciphertexts.|ប្រើ AES-SIV តែពេលចាំបាច់។`,
    ),
  ),
  "cryptographic-padding-reference": topic(
    "Padding fills the last block of a block cipher or shapes the input of RSA. Wrong padding handling leads to padding-oracle attacks.",
    "padding បំពេញ block ចុងក្រោយ ឬរៀបចំទិន្នន័យ RSA។ ការដោះស្រាយ padding ខុសនាំឱ្យមាន padding-oracle attack។",
    sec(
      "block",
      "Block cipher padding",
      "padding សម្រាប់ block cipher",
      `
PKCS#7 / PKCS#5|Append N bytes of value N (1..block size); full block added when already aligned.|បន្ថែម N byte តម្លៃ N។|"abc" + 13 x 0x0d
ANSI X9.23|Zero bytes then a final length byte.|byte សូន្យ ហើយ byte ប្រវែងចុងក្រោយ។
ISO/IEC 7816-4|0x80 then zero bytes.|0x80 ហើយ byte សូន្យ។
Zero padding|Ambiguous if data ends in zeros; avoid.|មិនច្បាស់ ជៀសវាង។
No padding|Stream modes (CTR, GCM, ChaCha20) need none.|មិនត្រូវការ។`,
    ),
    sec(
      "rsa",
      "RSA padding",
      "padding សម្រាប់ RSA",
      `
OAEP|Randomized, secure encryption padding.|សុវត្ថិភាព។
PKCS#1 v1.5|Legacy encryption padding with known oracle attacks; fine for signatures.|ចាស់ ល្អសម្រាប់ហត្ថលេខា។
PSS|Randomized signature padding.|padding ហត្ថលេខាចៃដន្យ។`,
    ),
    sec(
      "oracle",
      "Padding oracles",
      "ការលេចធ្លាយតាម padding (Padding oracle)",
      `
Cause|Different errors or timing for bad padding versus bad MAC.|កំហុស ឬពេលវេលាខុសគ្នា។
Defence|Authenticate the ciphertext first (AEAD or encrypt-then-MAC) and return one generic error.|ផ្ទៀងផ្ទាត់ ciphertext មុន។`,
    ),
  ),
  "salt-pepper-iv-and-nonce-reference": topic(
    "Salt, pepper, IV and nonce are all non-key inputs, but they have different jobs and different secrecy rules.",
    "Salt, pepper, IV និង nonce សុទ្ធតែជាធាតុបញ្ចូលក្រៅពីកូនសោ ប៉ុន្តែមានតួនាទី និងច្បាប់សម្ងាត់ខុសគ្នា។",
    sec(
      "terms",
      "Terms",
      "ពាក្យ",
      `
Salt|Random, unique per password, stored with the hash; defeats rainbow tables and shared cracking. 16+ bytes.|ចៃដន្យ មិនស្ទួនក្នុងមួយពាក្យសម្ងាត់ រក្សាទុកជាមួយ hash។
Pepper|One secret value for the whole application, kept outside the database (HSM, KMS), applied with HMAC.|តម្លៃសម្ងាត់មួយសម្រាប់កម្មវិធីទាំងមូល រក្សាក្រៅមូលដ្ឋានទិន្នន័យ។
IV|Initialization vector for CBC / CFB / OFB: unpredictable, random, same size as the block (16 bytes for AES).|IV សម្រាប់ CBC។
Nonce|Number used once: unique per key (GCM / ChaCha20 / CCM); may be a counter.|លេខប្រើម្ដង មិនស្ទួនក្នុងមួយកូនសោ។
Tweak / context|Public labels for domain separation (HKDF info, XTS tweak).|ស្លាកសាធារណៈ។`,
    ),
    sec(
      "rules",
      "Rules",
      "ច្បាប់",
      `
IV and nonce are public|Send them with the ciphertext; they need uniqueness, not secrecy.|ផ្ញើជាមួយ ciphertext។
Random nonce limits|96-bit random nonces: stay below about 2^32 messages per key (use XChaCha20 or a counter beyond that).|ក្រោម 2^32 សារក្នុងមួយកូនសោ។
Never derive a salt from the username alone|Use a random salt.|ប្រើ salt ចៃដន្យ។`,
    ),
  ),
  "password-hashing-reference": topic(
    "Store passwords only as slow, salted, memory-hard hashes so a database leak does not reveal them. Never encrypt or fast-hash passwords.",
    "រក្សាទុកពាក្យសម្ងាត់ជា hash យឺត មាន salt និងត្រូវការអង្គចងចាំច្រើនប៉ុណ្ណោះ។ កុំអ៊ិនគ្រីប ឬ hash លឿនទេ។",
    sec(
      "order",
      "Order of preference",
      "លំដាប់ជម្រើស",
      `
1. Argon2id|m = 19 MiB, t = 2, p = 1 minimum (OWASP).|អប្បបរមា m = 19 MiB, t = 2, p = 1។
2. scrypt|N = 2^17, r = 8, p = 1.|N = 2^17, r = 8, p = 1។
3. bcrypt|Cost 10 or more (12 recommended), 72-byte limit.|cost 12 ណែនាំ។
4. PBKDF2|600,000 iterations with HMAC-SHA256 (FIPS environments).|600,000 ដង។
Never|MD5, SHA-1, plain SHA-256, unsalted, reversible encryption.|កុំប្រើ។`,
    ),
    sec(
      "operations",
      "Operations",
      "ប្រតិបត្តិការ",
      `
Rehash on login|Upgrade parameters when a user logs in successfully and the stored cost is too low.|ធ្វើ hash ថ្មីពេលចូល។
Pepper|Optionally HMAC the password with a secret pepper before hashing.|អាចប្រើ pepper។
Rate limit|Slow hashing is not a substitute for login throttling and breach checks.|កំណត់អត្រាព្យាយាមចូល។
Maximum length|Set a sane maximum (128-1024) to avoid denial of service.|កំណត់ប្រវែងអតិបរមា។`,
    ),
  ),
};
