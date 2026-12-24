/* Per-family documentation templates (EN + KH) shared by the generated JWT Tools docs. */
import type { Family } from "@/tools/client/jwt/core/spec";
import type { DocLink, DocText } from "../types";

const p = (en: string, kh: string): DocText => ({ en, kh });
const link = (en: string, url: string): DocLink => ({ label: p(en, en), url });

export interface FamilyTemplate {
  step: DocText;
  bestPractice: DocText[];
  security: DocText[];
  errorProblem: DocText;
  errorCause: DocText;
  errorFix: DocText;
  verifyLabel: DocText;
  verifyCommand: string;
  links: DocLink[];
  related: string;
}

export const BROWSER_COMPAT: DocText = p(
  "Runs fully in the browser (WebCrypto); no server call",
  "ដំណើរការទាំងស្រុងក្នុងកម្មវិធីរុករក (WebCrypto) គ្មានការហៅម៉ាស៊ីនមេ",
);

/** Shown on every tool: decoding is not verifying. */
export const DECODE_VS_VERIFY: DocText = p(
  "Decoding is not verifying: anyone can create a token with any content, so trust claims only after the signature and the claims are verified with the right key and an explicit algorithm allow-list.",
  "ការឌិកូដមិនមែនជាការផ្ទៀងផ្ទាត់ទេ៖ អ្នកណាក៏អាចបង្កើត token ដែលមានមាតិកាអ្វីក៏បាន ដូច្នេះជឿ claims បន្ទាប់ពីផ្ទៀងផ្ទាត់ហត្ថលេខា និង claims ដោយកូនសោត្រឹមត្រូវ និងបញ្ជីក្បួនដោះស្រាយដែលអនុញ្ញាតច្បាស់លាស់ប៉ុណ្ណោះ។",
);

export const LOCAL_ONLY: DocText = p(
  "Tokens, secrets and private keys are processed only in your browser and are never stored, logged, added to history or put in a share link. Use throwaway test keys on sites you do not control.",
  "token សម្ងាត់ និងកូនសោឯកជនត្រូវបានដំណើរការតែក្នុងកម្មវិធីរុករក ហើយមិនត្រូវបានរក្សាទុក កត់ត្រា ដាក់ក្នុងប្រវត្តិ ឬតំណចែករំលែកទេ។ ប្រើកូនសោសាកល្បងនៅលើគេហទំព័រដែលអ្នកមិនគ្រប់គ្រង។",
);

const ALG_ALLOW: DocText = p(
  "alg none is rejected by default, the token header never chooses the verification algorithm silently, and key type and algorithm family must match (this blocks algorithm confusion between RS* and HS*).",
  "alg none ត្រូវបានបដិសេធតាមលំនាំដើម header របស់ token មិនជ្រើសក្បួនផ្ទៀងផ្ទាត់ដោយស្ងាត់ៗទេ ហើយប្រភេទកូនសោ និងក្បួនដោះស្រាយត្រូវតែត្រូវគ្នា (ការពារការច្រលំក្បួនរវាង RS* និង HS*)។",
);

const RFC = (n: string, t: string): DocLink => link(`RFC ${n} - ${t}`, `https://www.rfc-editor.org/rfc/rfc${n}`);
const JWT_LINKS = [RFC("7519", "JSON Web Token"), RFC("8725", "JWT Best Current Practices")];

const common = (
  step: DocText,
  verifyLabel: DocText,
  verifyCommand: string,
  related: string,
  links: DocLink[],
  extraSecurity: DocText[] = [],
  extraPractice: DocText[] = [],
  err?: [DocText, DocText, DocText],
): FamilyTemplate => ({
  step,
  bestPractice: [
    p(
      "Pin the algorithms you accept and check iss, aud, exp and nbf as well as the signature.",
      "កំណត់ក្បួនដោះស្រាយដែលអ្នកទទួលយក ហើយពិនិត្យ iss, aud, exp និង nbf ព្រមទាំងហត្ថលេខា។",
    ),
    ...extraPractice,
  ],
  security: [LOCAL_ONLY, DECODE_VS_VERIFY, ...extraSecurity],
  errorProblem: err?.[0] ?? p("The tool reports an error or an invalid token.", "ឧបករណ៍រាយការណ៍កំហុស ឬ token មិនត្រឹមត្រូវ។"),
  errorCause:
    err?.[1] ??
    p(
      "The token is not three Base64URL parts, the JSON is malformed, or the key or algorithm does not match.",
      "token មិនមែនជាបីផ្នែក Base64URL JSON មិនត្រឹមត្រូវ ឬកូនសោ ឬក្បួនដោះស្រាយមិនត្រូវគ្នា។",
    ),
  errorFix:
    err?.[2] ??
    p(
      "Paste the whole compact token without quotes, pick the algorithm that matches the key, and read the error message: it names the failing part.",
      "បិទភ្ជាប់ token ទាំងមូលដោយគ្មានសញ្ញាសម្រង់ ជ្រើសក្បួនដែលត្រូវនឹងកូនសោ ហើយអានសារកំហុសដែលបង្ហាញផ្នែកដែលបរាជ័យ។",
    ),
  verifyLabel,
  verifyCommand,
  links,
  related,
});

const DECODE_CMD = `printf '%s' "$JWT" | cut -d. -f2 | tr '_-' '/+' | openssl base64 -d -A`;
const jwtVerify = p("Cross-check the payload with openssl", "ផ្ទៀងផ្ទាត់ payload ជាមួយ openssl");

export const FAMILY_TEMPLATES: Record<Family, FamilyTemplate> = {
  decode: common(
    p(
      "Paste the token, run the tool and read the decoded parts. Remember the result is not verified.",
      "បិទភ្ជាប់ token ដំណើរការឧបករណ៍ ហើយអានផ្នែកដែលបានឌិកូដ។ ចាំថាលទ្ធផលមិនត្រូវបានផ្ទៀងផ្ទាត់ទេ។",
    ),
    jwtVerify,
    DECODE_CMD,
    "jwt-signature-validator",
    JWT_LINKS,
    [],
    [p("Use a validator tool before acting on any decoded claim.", "ប្រើឧបករណ៍ validator មុនពេលធ្វើសកម្មភាពលើ claim ណាមួយដែលបានឌិកូដ។")],
  ),
  validate: common(
    p(
      "Paste the token and the key, choose the allowed algorithms and run: the verdict lists every check.",
      "បិទភ្ជាប់ token និងកូនសោ ជ្រើសក្បួនដោះស្រាយដែលអនុញ្ញាត ហើយដំណើរការ៖ លទ្ធផលបង្ហាញរាល់ការត្រួតពិនិត្យ។",
    ),
    p("Cross-check the HS256 signature with openssl", "ផ្ទៀងផ្ទាត់ហត្ថលេខា HS256 ជាមួយ openssl"),
    `printf '%s' "$SIGNING_INPUT" | openssl dgst -sha256 -hmac "$SECRET" -binary | openssl base64 -A | tr '+/' '-_' | tr -d '='`,
    "jwt-signature-validator",
    JWT_LINKS,
    [ALG_ALLOW],
    [p("Never accept alg none and never take the key type from the token.", "កុំទទួលយក alg none ហើយកុំយកប្រភេទកូនសោពី token។")],
  ),
  algorithm: common(
    p(
      "Choose the algorithm and provide a key; run to sign or verify with exactly that algorithm.",
      "ជ្រើសក្បួនដោះស្រាយ និងផ្តល់កូនសោ រួចដំណើរការដើម្បីចុះហត្ថលេខា ឬផ្ទៀងផ្ទាត់ដោយក្បួននោះ។",
    ),
    p("Cross-check with openssl", "ផ្ទៀងផ្ទាត់ជាមួយ openssl"),
    `printf '%s' "$SIGNING_INPUT" | openssl dgst -sha256 -sign private.pem | openssl base64 -A | tr '+/' '-_' | tr -d '='`,
    "jwt-signing-algorithm-comparison",
    [RFC("7518", "JSON Web Algorithms"), RFC("8037", "EdDSA for JOSE"), ...JWT_LINKS],
    [ALG_ALLOW],
  ),
  claims: common(
    p(
      "Fill in the claims or paste a token, run the tool and review the claim report and time checks.",
      "បំពេញ claims ឬបិទភ្ជាប់ token ដំណើរការ ហើយពិនិត្យរបាយការណ៍ claim និងពេលវេលា។",
    ),
    jwtVerify,
    DECODE_CMD,
    "jwt-claims-validator",
    [RFC("7519", "Registered claims"), RFC("8725", "JWT Best Current Practices")],
    [],
    [p("Keep tokens short-lived and set exp, aud and iss on every token.", "រក្សា token ឱ្យមានអាយុខ្លី ហើយកំណត់ exp, aud និង iss លើគ្រប់ token។")],
  ),
  lifecycle: common(
    p(
      "Choose the scenario, run it and read the timeline produced by a fake in-memory auth server.",
      "ជ្រើសសេណារីយ៉ូ ដំណើរការ ហើយអានតារាងពេលវេលាដែលផលិតដោយម៉ាស៊ីនមេ auth ក្លែងក្នុងអង្គចងចាំ។",
    ),
    jwtVerify,
    DECODE_CMD,
    "jwt-claims-validator",
    JWT_LINKS,
    [
      p(
        "Simulators run on a fake in-memory server with fake issuers and keys; nothing is sent anywhere.",
        "ឧបករណ៍ក្លែងធ្វើដំណើរការលើម៉ាស៊ីនមេក្លែងក្នុងអង្គចងចាំ ជាមួយអ្នកចេញ និងកូនសោក្លែង គ្មានអ្វីត្រូវបានបញ្ជូនទេ។",
      ),
    ],
  ),
  jws: common(
    p(
      "Paste the JWS or the payload, set the key and algorithm, run and compare the parts shown.",
      "បិទភ្ជាប់ JWS ឬ payload កំណត់កូនសោ និងក្បួនដោះស្រាយ ដំណើរការ ហើយប្រៀបធៀបផ្នែកដែលបង្ហាញ។",
    ),
    p("Cross-check the signing input with openssl", "ផ្ទៀងផ្ទាត់ signing input ជាមួយ openssl"),
    `printf '%s' "$SIGNING_INPUT" | openssl dgst -sha256 -hmac "$SECRET" -binary | openssl base64 -A | tr '+/' '-_' | tr -d '='`,
    "jws-signature-validator",
    [RFC("7515", "JSON Web Signature"), RFC("7797", "JWS Unencoded Payload Option")],
    [ALG_ALLOW],
  ),
  jwe: common(
    p(
      "Choose the key-management and content-encryption algorithms, provide the key, run and read the result.",
      "ជ្រើសក្បួនគ្រប់គ្រងកូនសោ និងអ៊ិនគ្រីបមាតិកា ផ្តល់កូនសោ ដំណើរការ ហើយអានលទ្ធផល។",
    ),
    p("Inspect the JWE header with openssl", "ពិនិត្យ header របស់ JWE ជាមួយ openssl"),
    `printf '%s' "$JWE" | cut -d. -f1 | tr '_-' '/+' | openssl base64 -d -A`,
    "jwe-encryption-decryption",
    [RFC("7516", "JSON Web Encryption"), RFC("7518", "JSON Web Algorithms")],
    [
      p(
        "Encryption hides the content; it does not prove who sent it. Decrypting needs the private or shared key, which stays in your browser.",
        "ការអ៊ិនគ្រីបលាក់មាតិកា ប៉ុន្តែមិនបញ្ជាក់ថាអ្នកណាជាអ្នកផ្ញើទេ។ ការឌិគ្រីបត្រូវការកូនសោឯកជន ឬចែករំលែក ដែលនៅក្នុងកម្មវិធីរុករក។",
      ),
    ],
  ),
  jwk: common(
    p(
      "Paste the JWK, JWKS or PEM, run the tool and copy the converted or analysed result.",
      "បិទភ្ជាប់ JWK JWKS ឬ PEM ដំណើរការឧបករណ៍ ហើយចម្លងលទ្ធផល។",
    ),
    p("Cross-check the key with openssl", "ផ្ទៀងផ្ទាត់កូនសោជាមួយ openssl"),
    `openssl pkey -pubin -in public.pem -noout -text`,
    "jwk-validator",
    [RFC("7517", "JSON Web Key"), RFC("7638", "JWK Thumbprint")],
    [
      p(
        "Share only public keys (never d, p, q, dp, dq, qi, k); a JWKS endpoint must publish public keys only.",
        "ចែករំលែកតែកូនសោសាធារណៈ (កុំចែក d, p, q, dp, dq, qi, k) ហើយ JWKS endpoint ត្រូវបោះពុម្ពតែកូនសោសាធារណៈ។",
      ),
    ],
  ),
  keys: common(
    p(
      "Choose the key type or length, run and store the private key and secrets safely; the public part can be shared.",
      "ជ្រើសប្រភេទ ឬប្រវែងកូនសោ ដំណើរការ ហើយរក្សាកូនសោឯកជន និងសម្ងាត់ដោយសុវត្ថិភាព៖ ផ្នែកសាធារណៈអាចចែករំលែកបាន។",
    ),
    p("Check generated key strength with openssl", "ពិនិត្យកម្លាំងកូនសោជាមួយ openssl"),
    `openssl rand -base64 32`,
    "jwt-secret-generator",
    [RFC("7518", "Key sizes (section 3.2)"), RFC("7517", "JSON Web Key")],
    [
      p(
        "Generated keys come from the browser's secure random source (crypto.getRandomValues). Do not reuse a demo key in production.",
        "កូនសោដែលបង្កើតមកពីប្រភពចៃដន្យសុវត្ថិភាពរបស់កម្មវិធីរុករក។ កុំប្រើកូនសោសាកល្បងឡើងវិញក្នុងផលិតកម្ម។",
      ),
    ],
    [
      p(
        "Use at least 256 random bits for HS256 secrets and rotate keys on a schedule.",
        "ប្រើយ៉ាងតិច 256 bit ចៃដន្យសម្រាប់សម្ងាត់ HS256 ហើយបង្វិលកូនសោតាមកាលវិភាគ។",
      ),
    ],
  ),
  oauth: common(
    p(
      "Fill in the request values or paste a response, run and review the result. Nothing is sent to any server.",
      "បំពេញតម្លៃសំណើ ឬបិទភ្ជាប់ការឆ្លើយតប ដំណើរការ ហើយពិនិត្យលទ្ធផល។ គ្មានអ្វីត្រូវបានបញ្ជូនទៅម៉ាស៊ីនមេទេ។",
    ),
    p("Cross-check the PKCE challenge with openssl", "ផ្ទៀងផ្ទាត់ PKCE challenge ជាមួយ openssl"),
    `printf '%s' "$CODE_VERIFIER" | openssl dgst -sha256 -binary | openssl base64 -A | tr '+/' '-_' | tr -d '='`,
    "oauth-authorization-code-flow-simulator",
    [
      RFC("6749", "OAuth 2.0"),
      RFC("7636", "PKCE"),
      link("OpenID Connect Core 1.0", "https://openid.net/specs/openid-connect-core-1_0.html"),
    ],
    [
      p(
        "Request builders only produce text with placeholders for secrets and never contact an authorization server. Flow simulators use a fake in-memory server.",
        "ឧបករណ៍បង្កើតសំណើផលិតតែអត្ថបទជាមួយ placeholder សម្រាប់សម្ងាត់ ហើយមិនទាក់ទងម៉ាស៊ីនមេអនុញ្ញាតទេ។ ឧបករណ៍ក្លែងធ្វើប្រើម៉ាស៊ីនមេក្លែងក្នុងអង្គចងចាំ។",
      ),
    ],
  ),
  security: common(
    p(
      "Paste the token (and optionally the key or policy), run the analysis and work through the findings by severity.",
      "បិទភ្ជាប់ token (និងកូនសោ ឬគោលនយោបាយ) ដំណើរការការវិភាគ ហើយដោះស្រាយការរកឃើញតាមកម្រិតធ្ងន់ធ្ងរ។",
    ),
    p("Inspect the header with openssl", "ពិនិត្យ header ជាមួយ openssl"),
    `printf '%s' "$JWT" | cut -d. -f1 | tr '_-' '/+' | openssl base64 -d -A`,
    "jwt-security-analyzer",
    [
      RFC("8725", "JWT Best Current Practices"),
      link("OWASP JWT Cheat Sheet", "https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_for_Java_Cheat_Sheet.html"),
    ],
    [ALG_ALLOW],
    [
      p(
        "Treat every finding as a hint to verify, not as proof of an attack or of safety.",
        "ចាត់ទុកការរកឃើញនីមួយៗជាតម្រុយដើម្បីផ្ទៀងផ្ទាត់ មិនមែនជាភស្តុតាងនៃការវាយប្រហារ ឬសុវត្ថិភាពទេ។",
      ),
    ],
  ),
  codegen: common(
    p(
      "Choose the options, run and copy the generated snippet; replace every placeholder with a secret from your own secret store.",
      "ជ្រើសជម្រើស ដំណើរការ ហើយចម្លងកូដដែលបានបង្កើត ជំនួស placeholder ទាំងអស់ដោយសម្ងាត់ពីកន្លែងរក្សាសម្ងាត់របស់អ្នក។",
    ),
    p("Syntax-check the generated JSON or YAML", "ពិនិត្យវាក្យសម្ព័ន្ធ JSON ឬ YAML ដែលបានបង្កើត"),
    `python3 -m json.tool generated.json`,
    "javascript-jwt-code-generator",
    JWT_LINKS,
    [
      p(
        "Generated code uses placeholders for secrets and escapes your input so it cannot inject code. Review it before deployment.",
        "កូដដែលបានបង្កើតប្រើ placeholder សម្រាប់សម្ងាត់ ហើយ escape ការបញ្ចូលរបស់អ្នក ដើម្បីកុំឱ្យចាក់បញ្ចូលកូដ។ ត្រួតពិនិត្យមុនដាក់ឱ្យប្រើ។",
      ),
    ],
  ),
  testing: common(
    p(
      "Choose the scenario, run it and read the fake token, key and verdicts. Everything stays in memory in your browser.",
      "ជ្រើសសេណារីយ៉ូ ដំណើរការ ហើយអាន token កូនសោ និងលទ្ធផលក្លែង។ ទាំងអស់នៅក្នុងអង្គចងចាំនៃកម្មវិធីរុករក។",
    ),
    jwtVerify,
    DECODE_CMD,
    "jwt-token-verification-tester",
    JWT_LINKS,
    [
      p(
        "Test tokens use obviously fake issuers and fixed throwaway keys; never reuse them outside tests.",
        "token សាកល្បងប្រើអ្នកចេញក្លែងច្បាស់ និងកូនសោសាកល្បងថេរ កុំប្រើក្រៅការសាកល្បង។",
      ),
    ],
  ),
  reference: common(
    p(
      "Type a search term (English or Khmer) or leave it empty to list all entries, then read the matching reference.",
      "វាយពាក្យស្វែងរក (អង់គ្លេស ឬខ្មែរ) ឬទុកទទេដើម្បីបង្ហាញទាំងអស់ រួចអានឯកសារយោង។",
    ),
    p("Read the specification", "អានលក្ខណៈបច្ចេកទេស"),
    `curl -s https://www.rfc-editor.org/rfc/rfc7519.txt | head -n 40`,
    "jwt-registered-claims-reference",
    [RFC("7519", "JSON Web Token"), RFC("7515", "JSON Web Signature"), RFC("7516", "JSON Web Encryption"), RFC("7517", "JSON Web Key")],
  ),
};
