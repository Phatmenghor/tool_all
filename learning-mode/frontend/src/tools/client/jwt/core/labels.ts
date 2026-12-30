/* EN + KH labels and help for the option names shared by many JWT tools. A tool's own `label`/`help` wins over these. */
import type { Pair } from "./errors";
import type { JwtOption } from "./spec";

export const LABELS: Record<string, { label: Pair; help: Pair }> = {
  token: {
    label: ["Token", "Token"],
    help: [
      "The compact JWT or JWS to process (header.payload.signature). A leading Bearer prefix is ignored.",
      "JWT ឬ JWS ទម្រង់ចង្អៀតដែលត្រូវដំណើរការ (header.payload.signature)។ បុព្វបទ Bearer ត្រូវបានមិនយកចិត្តទុកដាក់។",
    ],
  },
  token2: { label: ["Second token", "Token ទីពីរ"], help: ["The token to compare with the first one.", "token សម្រាប់ប្រៀបធៀបជាមួយ token ទីមួយ។"] },
  key: {
    label: ["Key", "កូនសោ"],
    help: [
      "The key as JWK, JWKS, PEM (public key, private key or certificate) or a bare secret. It is processed only in your browser and never stored.",
      "កូនសោជា JWK, JWKS, PEM (កូនសោសាធារណៈ ឯកជន ឬវិញ្ញាបនបត្រ) ឬសម្ងាត់ធម្មតា។ ដំណើរការតែក្នុងកម្មវិធីរុករក ហើយមិនត្រូវបានរក្សាទុកទេ។",
    ],
  },
  secret: {
    label: ["Secret", "សម្ងាត់"],
    help: [
      "The shared HMAC secret. It stays in your browser and is never stored or logged.",
      "សម្ងាត់ HMAC ដែលចែករំលែក។ នៅតែក្នុងកម្មវិធីរុករក ហើយមិនត្រូវបានរក្សាទុក ឬកត់ត្រាទេ។",
    ],
  },
  secretEncoding: {
    label: ["Secret encoding", "ការអ៊ិនកូដសម្ងាត់"],
    help: [
      "How a bare secret text is read as bytes: UTF-8 text, Base64URL, Base64 or hex.",
      "របៀបអានអត្ថបទសម្ងាត់ជាបៃ៖ អត្ថបទ UTF-8, Base64URL, Base64 ឬ hex។",
    ],
  },
  privateKey: {
    label: ["Private key", "កូនសោឯកជន"],
    help: [
      "A private key as JWK or PKCS#8/PKCS#1/SEC1 PEM. Use throwaway keys for tests; never paste a production key into any website you do not control.",
      "កូនសោឯកជនជា JWK ឬ PEM។ ប្រើកូនសោសាកល្បងសម្រាប់ការសាកល្បង កុំបិទភ្ជាប់កូនសោផលិតកម្មលើគេហទំព័រដែលអ្នកមិនគ្រប់គ្រង។",
    ],
  },
  publicKey: {
    label: ["Public key", "កូនសោសាធារណៈ"],
    help: ["A public key as JWK, JWKS, SPKI PEM or X.509 certificate.", "កូនសោសាធារណៈជា JWK, JWKS, SPKI PEM ឬវិញ្ញាបនបត្រ X.509។"],
  },
  jwk: { label: ["JWK", "JWK"], help: ["A JSON Web Key (RFC 7517) as JSON.", "JSON Web Key (RFC 7517) ជា JSON។"] },
  jwks: { label: ["JWKS", "JWKS"], help: ['A JSON Web Key Set: {"keys": [...]}.', 'សំណុំ JSON Web Key៖ {"keys": [...]}។'] },
  pem: { label: ["PEM", "PEM"], help: ["PEM text (-----BEGIN ...-----).", "អត្ថបទ PEM (-----BEGIN ...-----)។"] },
  algorithm: { label: ["Algorithm", "ក្បួនដោះស្រាយ"], help: ["The JWS signing algorithm (alg).", "ក្បួនដោះស្រាយចុះហត្ថលេខា JWS (alg)។"] },
  allowedAlgorithms: {
    label: ["Allowed algorithms", "ក្បួនដោះស្រាយដែលអនុញ្ញាត"],
    help: [
      "Comma-separated algorithms you accept. The token header can never widen this list. Empty means the algorithms that fit the key type.",
      "ក្បួនដោះស្រាយដែលអ្នកទទួលយក បំបែកដោយក្បៀស។ header របស់ token មិនអាចពង្រីកបញ្ជីនេះបានទេ។ ទទេមានន័យថាក្បួនដែលសមនឹងប្រភេទកូនសោ។",
    ],
  },
  header: {
    label: ["Header JSON", "JSON របស់ header"],
    help: [
      'Extra header members as a JSON object, for example {"kid":"key-1"}. alg is set by the algorithm option.',
      'សមាជិក header បន្ថែមជា JSON object ឧទាហរណ៍ {"kid":"key-1"}។ alg ត្រូវបានកំណត់ដោយជម្រើសក្បួនដោះស្រាយ។',
    ],
  },
  payload: {
    label: ["Payload (claims) JSON", "JSON របស់ payload (claims)"],
    help: ["The claims as a JSON object.", "claims ជា JSON object។"],
  },
  claims: { label: ["Claims JSON", "JSON របស់ claims"], help: ["The claims as a JSON object.", "claims ជា JSON object។"] },
  kid: {
    label: ["Key ID (kid)", "លេខសម្គាល់កូនសោ (kid)"],
    help: ["Key identifier placed in the header, or used to select a key from a JWKS.", "លេខសម្គាល់កូនសោដាក់ក្នុង header ឬប្រើជ្រើសកូនសោពី JWKS។"],
  },
  now: {
    label: ["Current time (override)", "ពេលវេលាបច្ចុប្បន្ន (កំណត់ដោយខ្លួនឯង)"],
    help: [
      "Leave empty to use the real clock, or give Unix seconds or an ISO 8601 date to check as of another moment.",
      "ទុកទទេដើម្បីប្រើនាឡិកាពិត ឬបញ្ចូលវិនាទី Unix ឬកាលបរិច្ឆេទ ISO 8601 ដើម្បីពិនិត្យនៅពេលផ្សេង។",
    ],
  },
  clockSkew: {
    label: ["Clock skew (seconds)", "ភាពខុសគ្នានាឡិកា (វិនាទី)"],
    help: [
      "Leeway in seconds applied to exp, nbf and iat. Keep it small (60 seconds or less).",
      "ពេលអនុគ្រោះជាវិនាទីសម្រាប់ exp, nbf និង iat។ រក្សាវាតូច (60 វិនាទី ឬតិចជាង)។",
    ],
  },
  issuer: {
    label: ["Expected issuer (iss)", "អ្នកចេញដែលរំពឹង (iss)"],
    help: ["Expected iss value(s), comma-separated. Compared as exact strings.", "តម្លៃ iss ដែលរំពឹង បំបែកដោយក្បៀស។ ប្រៀបធៀបជាអក្សរពិតប្រាកដ។"],
  },
  audience: {
    label: ["Expected audience (aud)", "អ្នកទទួលដែលរំពឹង (aud)"],
    help: [
      "Expected aud value(s), comma-separated. The token passes when its aud contains one of them.",
      "តម្លៃ aud ដែលរំពឹង បំបែកដោយក្បៀស។ token ឆ្លងពេល aud មានមួយក្នុងចំណោមនោះ។",
    ],
  },
  subject: {
    label: ["Expected subject (sub)", "ប្រធានបទដែលរំពឹង (sub)"],
    help: ["Expected sub value(s), comma-separated.", "តម្លៃ sub ដែលរំពឹង បំបែកដោយក្បៀស។"],
  },
  requireExp: { label: ["Require exp", "តម្រូវ exp"], help: ["Fail when the token has no exp claim.", "បរាជ័យពេល token គ្មាន claim exp។"] },
  requireIat: { label: ["Require iat", "តម្រូវ iat"], help: ["Fail when the token has no iat claim.", "បរាជ័យពេល token គ្មាន claim iat។"] },
  requireNbf: { label: ["Require nbf", "តម្រូវ nbf"], help: ["Fail when the token has no nbf claim.", "បរាជ័យពេល token គ្មាន claim nbf។"] },
  requireJti: { label: ["Require jti", "តម្រូវ jti"], help: ["Fail when the token has no jti claim.", "បរាជ័យពេល token គ្មាន claim jti។"] },
  maxLifetime: {
    label: ["Maximum lifetime", "អាយុកាលអតិបរមា"],
    help: [
      "Longest allowed exp - iat, for example 15m, 1h or 86400 (seconds).",
      "exp - iat វែងបំផុតដែលអនុញ្ញាត ឧទាហរណ៍ 15m, 1h ឬ 86400 (វិនាទី)។",
    ],
  },
  expiresIn: {
    label: ["Expires in", "ផុតកំណត់ក្នុងរយៈពេល"],
    help: ["Lifetime from issue time, for example 15m, 1h, 7d, or seconds.", "អាយុកាលចាប់ពីពេលចេញ ឧទាហរណ៍ 15m, 1h, 7d ឬវិនាទី។"],
  },
  notBefore: {
    label: ["Not before (delay)", "មិនមុនពេល (ពន្យារ)"],
    help: ["Delay before the token becomes valid, for example 0s or 30s.", "ពន្យារមុន token ចាប់ផ្តើមមានសុពលភាព ឧទាហរណ៍ 0s ឬ 30s។"],
  },
  issuedAt: {
    label: ["Issued at (iat)", "ចេញនៅ (iat)"],
    help: ["Issue time as Unix seconds or ISO 8601. Empty uses the current time.", "ពេលចេញជាវិនាទី Unix ឬ ISO 8601។ ទទេប្រើពេលបច្ចុប្បន្ន។"],
  },
  format: { label: ["Output format", "ទម្រង់លទ្ធផល"], help: ["How the result is written.", "របៀបសរសេរលទ្ធផល។"] },
  indent: { label: ["Indent", "ការចូលបន្ទាត់"], help: ["Spaces per indentation level.", "ចំនួនចន្លោះក្នុងមួយកម្រិតចូលបន្ទាត់។"] },
  query: {
    label: ["Search", "ស្វែងរក"],
    help: ["Filter the reference entries by text (English or Khmer).", "ត្រងធាតុយោងតាមអត្ថបទ (អង់គ្លេស ឬខ្មែរ)។"],
  },
  seed: {
    label: ["Scenario seed", "គ្រាប់ពូជសេណារីយ៉ូ"],
    help: [
      "Seed for the fake in-memory simulation so the same inputs always give the same story. Not used for real key generation.",
      "គ្រាប់ពូជសម្រាប់ការក្លែងធ្វើក្នុងអង្គចងចាំ ដូច្នេះធាតុចូលដូចគ្នាផ្តល់លទ្ធផលដូចគ្នា។ មិនប្រើសម្រាប់ការបង្កើតកូនសោពិតទេ។",
    ],
  },
  bits: { label: ["Key size (bits)", "ទំហំកូនសោ (ប៊ីត)"], help: ["Key size in bits.", "ទំហំកូនសោជាប៊ីត។"] },
  curve: { label: ["Curve", "ខ្សែកោង"], help: ["The elliptic curve.", "ខ្សែកោងអេលីបទិក។"] },
  language: {
    label: ["Language / framework", "ភាសា / ក្របខ័ណ្ឌ"],
    help: ["Target language or framework for the generated code.", "ភាសា ឬក្របខ័ណ្ឌគោលដៅសម្រាប់កូដដែលបានបង្កើត។"],
  },
  secretPlaceholder: {
    label: ["Secret placeholder", "កន្លែងដាក់សម្ងាត់"],
    help: [
      "Name of the environment variable or secret the generated code reads. The secret itself is never written into the code.",
      "ឈ្មោះអថេរបរិស្ថាន ឬសម្ងាត់ដែលកូដអាន។ សម្ងាត់ខ្លួនវាមិនត្រូវបានសរសេរក្នុងកូដទេ។",
    ],
  },
};

const FALLBACK_LABEL = (name: string): Pair => {
  const en = name.replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
  return [en, en];
};

/** Label of an option: the tool's own pair, then the shared dictionary, then a de-camelled English fallback. */
export function labelOf(o: Pick<JwtOption, "name" | "label">): Pair {
  return o.label ?? LABELS[o.name]?.label ?? FALLBACK_LABEL(o.name);
}
export function helpOf(o: Pick<JwtOption, "name" | "help">): Pair | null {
  return o.help ?? LABELS[o.name]?.help ?? null;
}
