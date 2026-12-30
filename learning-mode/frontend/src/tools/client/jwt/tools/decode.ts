/* Group: JWT Encoding & Decoding (13 tools). Decoders only read; the encoder, generator and editor build tokens. */
import { Opts } from "../../shared/opts";
import { TextOut } from "../../shared/report";
import { b64Any, b64uDecode, b64uEncode, b64uEncodeText, fromHex, MAX_TOKEN_CHARS, strictUtf8, toHex, utf8 } from "../core/bytes";
import { nowSeconds, parseDuration, isoUtc } from "../core/claims";
import { decodeReport, timeClaims } from "../core/decode";
import { failErr, pick, type Pair } from "../core/errors";
import { khSentence } from "../core/kh-report";
import { FX_HS_SECRET, FX_KEYS, FX_NOW, FX_TOKENS } from "../core/fixtures";
import { isObject, parseCompact, parseJson, signCompact, unsecuredCompact, type JsonObject } from "../core/jwt";
import { parseKeys, selectKey } from "../core/keys";
import { ALG_TABLE, SIGNING_ALGS, signingInput } from "../core/sign";
import {
  decodeOnly,
  form,
  jsonOut,
  select,
  text,
  textarea,
  bool,
  num,
  secretBox,
  textOut,
  type JwtOption,
  type JwtTool,
} from "../core/spec";
import { keyReadOf, SECRET_ENCODINGS } from "../core/validate-lib";

const P = (en: string, kh: string): Pair => [en, kh];
const NOW = String(FX_NOW + 600);
const tokenIn = (o: Opts): string => o.str("token", null, true, null, MAX_TOKEN_CHARS)!;
const nowOf = (o: Opts) => nowSeconds(o.str("now", ""));
const jsonObj = (raw: string | null, what: string): JsonObject => {
  if (!raw || !raw.trim()) return {};
  const v = parseJson(raw, what);
  if (!isObject(v)) return failErr("notObject", { what });
  return v;
};
const NODE_DECODE = `node -e "const p=process.argv[1].split('.');console.log(JSON.stringify(JSON.parse(Buffer.from(p[1],'base64url')),null,2))" "$TOKEN"`;
const VERIFY_DECODE: Pair = P("Decode the payload with Node.js (no verification)", "ឌិកូដ payload ដោយ Node.js (គ្មានការផ្ទៀងផ្ទាត់)");

const tokenOnly: JwtOption[] = [textarea("token", { required: true }), text("now", "")];
const encOpt = select("secretEncoding", SECRET_ENCODINGS, "utf8");
const algOpt = select("algorithm", SIGNING_ALGS, "HS256");
const keyOptional = textarea("key");

// ---------------------------------------------------------------------------------------------- signing helper
async function buildToken(
  o: Opts,
  header: JsonObject,
  payload: JsonObject | string,
): Promise<{ token: string; alg: string; unsigned: boolean; warnings: string[] }> {
  const alg = o.str("algorithm", "HS256")!;
  const warnings: string[] = [];
  if (alg === "none") {
    if (!o.bool("allowUnsigned", false))
      failErr("badOption", {
        name: "algorithm",
        reason: "alg none creates an unsigned token and is refused unless you tick 'Allow unsigned demo token'",
      });
    warnings.push("UNSIGNED demo token (alg none): anyone can forge it. Use it only to test that your verifier rejects it.");
    return { token: unsecuredCompact(header, payload), alg, unsigned: true, warnings };
  }
  if (!SIGNING_ALGS.includes(alg)) failErr("badAlg", { alg: alg.slice(0, 40) });
  const keyText = o.str("key", null, false, null, 100_000) ?? o.str("secret", null, false, null, 100_000);
  if (!keyText) failErr("noKey");
  const k = selectKey(parseKeys(keyText!, keyReadOf(o)), o.str("kid", "") || undefined);
  if (alg.startsWith("HS")) {
    const bytes = Math.floor((k.jwk.k as string).length * 0.75);
    if (bytes < ALG_BYTES(alg))
      warnings.push(`The secret is ${bytes} bytes; RFC 7518 3.2 asks for at least ${ALG_BYTES(alg)} bytes for ${alg}.`);
  }
  const token = await signCompact({ ...header, alg }, payload, k.jwk);
  return { token, alg, unsigned: false, warnings };
}
const ALG_BYTES = (alg: string) => (ALG_TABLE[alg].sigBytes ?? 32) as number;

const signOpts: JwtOption[] = [algOpt, secretBox("secret"), textarea("key"), encOpt, text("kid", "")];
const ALG_WITH_NONE = ["none", ...SIGNING_ALGS];
const algNone = select("algorithm", ALG_WITH_NONE, "HS256");
const allowUnsigned = bool("allowUnsigned", false, {
  label: P("Allow unsigned demo token", "អនុញ្ញាត token សាកល្បងគ្មានហត្ថលេខា"),
  help: P(
    "Only for tests: lets algorithm none create an unsigned token. Real verifiers must reject it.",
    "សម្រាប់តែការសាកល្បង៖ អនុញ្ញាតឱ្យ none បង្កើត token គ្មានហត្ថលេខា។ អ្នកផ្ទៀងផ្ទាត់ពិតត្រូវបដិសេធវា។",
  ),
});

const encoder: JwtTool = {
  nameKh: "កម្មវិធីអ៊ិនកូដ JWT",
  family: "decode",
  overview: P(
    "Build a signed compact JWT from a header and a payload you write yourself, with your own key.",
    "បង្កើត JWT ទម្រង់ចង្អៀតដែលបានចុះហត្ថលេខាពី header និង payload ដែលអ្នកសរសេរខ្លួនឯង ដោយប្រើកូនសោរបស់អ្នក។",
  ),
  purpose: P(
    "Turn JSON into header.payload.signature exactly as written, with no automatic claims.",
    "បម្លែង JSON ទៅជា header.payload.signature តាមដែលសរសេរពិតប្រាកដ ដោយគ្មាន claims ស្វ័យប្រវត្តិ។",
  ),
  whenToUse: P(
    "Use it to craft test tokens or to reproduce a token from a bug report with known keys.",
    "ប្រើវាដើម្បីបង្កើត token សាកល្បង ឬបង្កើតឡើងវិញ token ពីរបាយការណ៍កំហុសដោយប្រើកូនសោដែលស្គាល់។",
  ),
  useCase: P(
    "Create an RS256 token with a throwaway key to test an API gateway rule.",
    "បង្កើត token RS256 ដោយកូនសោសាកល្បងដើម្បីសាកល្បងច្បាប់ API gateway។",
  ),
  options: [
    textarea("header"),
    textarea("payload", { required: true }),
    algNone,
    ...signOpts.slice(1),
    allowUnsigned,
    text("expiresIn", ""),
    nowOpt(),
  ],
  run: form(async (o) => {
    const header = jsonObj(o.str("header", ""), "The header");
    const payload = jsonObj(o.str("payload", null, true), "The payload");
    const exp = o.str("expiresIn", "");
    if (exp) {
      const now = nowOf(o);
      if (!("iat" in payload)) payload.iat = now;
      if (!("exp" in payload)) payload.exp = now + parseDuration(exp, "expiresIn");
    }
    const r = await buildToken(o, { typ: "JWT", ...header }, payload);
    return textOut(r.token + "\n", "jwt.txt", {
      algorithm: r.alg,
      signed: !r.unsigned,
      ...(r.warnings.length ? { warning: r.warnings.join(" ") } : {}),
    });
  }),
  samples: [
    { algorithm: "HS256", secret: FX_HS_SECRET, payload: JSON.stringify({ sub: "user-1234", iat: FX_NOW }), header: "" },
    {
      algorithm: "RS256",
      key: FX_KEYS.rsa.privatePem,
      kid: "",
      header: '{"kid":"demo-rsa"}',
      payload: JSON.stringify({ sub: "user-1234", scope: "read:profile" }),
      expiresIn: "15m",
      now: String(FX_NOW),
    },
  ],
  related: "jwt-generator",
  limits: P(
    "Signs in your browser with the key you paste. It never contacts a server and never stores the key, but a pasted production key is still a risk: use throwaway keys.",
    "ចុះហត្ថលេខាក្នុងកម្មវិធីរុករក ដោយកូនសោដែលអ្នកបិទភ្ជាប់។ មិនទាក់ទងម៉ាស៊ីនមេ ហើយមិនរក្សាទុកកូនសោទេ ប៉ុន្តែកូនសោផលិតកម្មនៅតែមានហានិភ័យ៖ ប្រើកូនសោសាកល្បង។",
  ),
  verifyLabel: P("Check the payload with Node.js", "ពិនិត្យ payload ដោយ Node.js"),
  verifyCommand: NODE_DECODE,
};

function nowOpt(): JwtOption {
  return text("now", "");
}

const generator: JwtTool = {
  nameKh: "កម្មវិធីបង្កើត JWT",
  family: "decode",
  overview: P(
    "Generate a ready-to-use signed JWT from simple claim fields: issuer, subject, audience, scope and lifetime.",
    "បង្កើត JWT ដែលបានចុះហត្ថលេខាពី claim សាមញ្ញ៖ issuer, subject, audience, scope និងអាយុកាល។",
  ),
  purpose: P(
    "Fill iss, sub, aud, iat, nbf and exp for you and sign the result.",
    "បំពេញ iss, sub, aud, iat, nbf និង exp ឱ្យអ្នក ហើយចុះហត្ថលេខាលើលទ្ធផល។",
  ),
  whenToUse: P(
    "Use it when you need a valid-looking token quickly for development or demos.",
    "ប្រើនៅពេលអ្នកត្រូវការ token មើលទៅត្រឹមត្រូវយ៉ាងឆាប់សម្រាប់ការអភិវឌ្ឍ ឬបង្ហាញ។",
  ),
  useCase: P(
    "Make a 15 minute HS256 access token with scope read:profile for a local API.",
    "បង្កើត access token HS256 រយៈពេល 15 នាទី ជាមួយ scope read:profile សម្រាប់ API ក្នុងម៉ាស៊ីន។",
  ),
  options: [
    algOpt,
    ...signOpts.slice(1),
    text("issuer", ""),
    text("subject", ""),
    text("audience", ""),
    text("scope", "", {
      label: P("Scope", "វិសាលភាព (scope)"),
      help: P("Space-separated scopes to put in the scope claim.", "scope ដែលបំបែកដោយចន្លោះ សម្រាប់ដាក់ក្នុង claim scope។"),
    }),
    text("expiresIn", "1h"),
    text("notBefore", ""),
    textarea("payload"),
    bool("addJti", false, {
      label: P("Add random jti", "បន្ថែម jti ចៃដន្យ"),
      help: P("Add a random JWT ID claim.", "បន្ថែម claim JWT ID ចៃដន្យ។"),
    }),
    nowOpt(),
  ],
  run: form(async (o) => {
    const now = nowOf(o);
    const p: JsonObject = jsonObj(o.str("payload", ""), "The extra claims");
    const set = (k: string, v: string | null) => {
      if (v && !(k in p)) p[k] = v;
    };
    set("iss", o.str("issuer", ""));
    set("sub", o.str("subject", ""));
    const aud = (o.str("audience", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (aud.length && !("aud" in p)) p.aud = aud.length === 1 ? aud[0] : aud;
    set("scope", o.str("scope", ""));
    if (!("iat" in p)) p.iat = now;
    const nbf = o.str("notBefore", "");
    if (nbf && !("nbf" in p)) p.nbf = now + parseDuration(nbf, "notBefore");
    const exp = o.str("expiresIn", "1h")!;
    if (!("exp" in p)) p.exp = now + parseDuration(exp, "expiresIn");
    if (o.bool("addJti", false)) p.jti = crypto.randomUUID();
    const r = await buildToken(o, { typ: "JWT" }, p);
    return textOut(r.token + "\n", "jwt.txt", {
      algorithm: r.alg,
      expiresAt: isoUtc(p.exp as number) ?? "",
      ...(r.warnings.length ? { warning: r.warnings.join(" ") } : {}),
    });
  }),
  samples: [
    {
      algorithm: "HS256",
      secret: FX_HS_SECRET,
      issuer: "https://issuer.example.test",
      subject: "user-1234",
      audience: "https://api.example.test",
      scope: "read:profile",
      expiresIn: "15m",
      now: String(FX_NOW),
    },
    {
      algorithm: "EdDSA",
      key: JSON.stringify(FX_KEYS.ed25519.privateJwk),
      subject: "svc-billing",
      audience: "a, b",
      expiresIn: "1d",
      notBefore: "30s",
      payload: '{"role":"service"}',
      now: String(FX_NOW),
    },
  ],
  related: "jwt-encoder",
  limits: P(
    "Generated tokens are only as trustworthy as the key you sign with. Random jti values make the output differ on every run.",
    "token ដែលបានបង្កើតគួរឱ្យទុកចិត្តតែតាមកូនសោដែលអ្នកប្រើចុះហត្ថលេខា។ តម្លៃ jti ចៃដន្យធ្វើឱ្យលទ្ធផលខុសគ្នាគ្រប់ពេល។",
  ),
  verifyLabel: P("Check the payload with Node.js", "ពិនិត្យ payload ដោយ Node.js"),
  verifyCommand: NODE_DECODE,
};

// ---------------------------------------------------------------------------------------------- decoders
const decoder: JwtTool = {
  nameKh: "កម្មវិធីឌិកូដ JWT",
  family: "decode",
  overview: P(
    "Read the header, payload and times of any JWT. Decoding only: the signature is never checked here.",
    "អានក្បាល payload និងពេលវេលានៃ JWT ណាមួយ។ ឌិកូដតែប៉ុណ្ណោះ៖ មិនពិនិត្យហត្ថលេខាទេ។",
  ),
  purpose: P(
    "Show what a token claims, with readable dates, without implying that the claims are true.",
    "បង្ហាញអ្វីដែល token អះអាង ជាមួយកាលបរិច្ឆេទអាចអានបាន ដោយមិនបញ្ជាក់ថា claims ពិតទេ។",
  ),
  whenToUse: P(
    "Use it to debug what an identity provider issued. Use a validator to decide whether to trust it.",
    "ប្រើដើម្បីដោះស្រាយថាអ្នកផ្តល់អត្តសញ្ញាណបានចេញអ្វី។ ប្រើ validator ដើម្បីសម្រេចថាទុកចិត្តឬអត់។",
  ),
  useCase: P(
    "Paste an access token from your browser dev tools and check its exp and scope.",
    "បិទភ្ជាប់ access token ពី dev tools ហើយពិនិត្យ exp និង scope។",
  ),
  options: tokenOnly,
  run: form((o) => jsonOut(decodeReport(tokenIn(o), nowOf(o)), "jwt-decoded.json")),
  samples: [
    { token: FX_TOKENS.HS256, now: NOW },
    { token: FX_TOKENS.none, now: NOW },
  ],
  related: "jwt-validator",
  limits: P("Decode only. It cannot tell a genuine token from a forged one.", "ឌិកូដតែប៉ុណ្ណោះ។ វាមិនអាចបែងចែក token ពិតពី token ក្លែងក្លាយបានទេ។"),
  verifyLabel: VERIFY_DECODE,
  verifyCommand: NODE_DECODE,
};

/** Accepts a whole token or one bare Base64URL segment. */
function segment(o: Opts, which: 0 | 1): { value: unknown; text: string; whole: boolean } {
  const raw = tokenIn(o).trim();
  if (!raw.includes(".") && !/^bearer\s/i.test(raw)) {
    const t = strictUtf8(b64uDecode(raw, which === 0 ? "Header" : "Payload"));
    if (t === null) return failErr("badB64", { what: "Segment", reason: "is not valid UTF-8" });
    return { value: parseJson(t, which === 0 ? "The header" : "The payload"), text: t, whole: false };
  }
  const t = parseCompact(raw);
  return which === 0
    ? { value: t.header, text: t.headerText, whole: true }
    : { value: t.payload ?? t.payloadText, text: t.payloadText, whole: true };
}

const headerDecoder: JwtTool = {
  nameKh: "កម្មវិធីឌិកូដ Header JWT",
  family: "decode",
  overview: P(
    "Decode only the header of a JWT (or a bare Base64URL header segment) and explain alg, typ, kid and risky members.",
    "ឌិកូដតែ header នៃ JWT (ឬផ្នែក header Base64URL) ហើយពន្យល់ alg, typ, kid និងសមាជិកដែលមានហានិភ័យ។",
  ),
  purpose: P(
    "Find out which algorithm and key a token claims to use before you pick a verification key.",
    "ដឹងថា token អះអាងថាប្រើក្បួន និងកូនសោអ្វី មុនជ្រើសកូនសោផ្ទៀងផ្ទាត់។",
  ),
  whenToUse: P(
    "Use it to read kid and alg when routing a token to the right key. The header is untrusted input.",
    "ប្រើដើម្បីអាន kid និង alg ពេលបញ្ជូន token ទៅកូនសោត្រឹមត្រូវ។ header ជាទិន្នន័យមិនគួរទុកចិត្ត។",
  ),
  useCase: P("Check whether a token header carries a kid that your JWKS contains.", "ពិនិត្យថា header របស់ token មាន kid ដែល JWKS របស់អ្នកមាន។"),
  options: [textarea("token", { required: true })],
  run: form((o) => {
    const s = segment(o, 0);
    const h = isObject(s.value) ? s.value : {};
    const alg = typeof h.alg === "string" ? h.alg : null;
    const notes: string[] = [];
    if (alg === null) notes.push("No alg member.");
    else if (alg.toLowerCase() === "none") notes.push("alg none: unsigned token.");
    else if (!(alg in ALG_TABLE)) notes.push("Unknown or unsupported alg.");
    for (const k of ["jku", "x5u", "jwk", "x5c", "crit"])
      if (k in h) notes.push(`${k} present: treat as untrusted input (never auto-fetch or trust).`);
    return {
      verification: decodeOnly(),
      header: s.value,
      algorithm: alg
        ? { name: alg, known: alg in ALG_TABLE, ...(ALG_TABLE[alg] ? { family: ALG_TABLE[alg].family, rfc: ALG_TABLE[alg].rfc } : {}) }
        : null,
      keyId: typeof h.kid === "string" ? h.kid : null,
      type: typeof h.typ === "string" ? h.typ : null,
      input: s.whole ? "full token" : "bare header segment",
      notes,
    };
  }),
  samples: [{ token: FX_TOKENS.RS256 }, { token: FX_TOKENS.HS256.split(".")[0] }],
  related: "jwt-payload-decoder",
  limits: P(
    "The header is attacker-controlled. Never use alg, jku, x5u or jwk from it to choose your key or algorithm.",
    "header ស្ថិតក្រោមការគ្រប់គ្រងរបស់អ្នកវាយប្រហារ។ កុំប្រើ alg, jku, x5u ឬ jwk ពីវាដើម្បីជ្រើសកូនសោ ឬក្បួន។",
  ),
  verifyLabel: P("Decode the header with Node.js", "ឌិកូដ header ដោយ Node.js"),
  verifyCommand: `node -e "console.log(Buffer.from(process.argv[1].split('.')[0],'base64url').toString())" "$TOKEN"`,
};

const payloadDecoder: JwtTool = {
  nameKh: "កម្មវិធីឌិកូដ Payload JWT",
  family: "decode",
  overview: P(
    "Decode only the payload (claims) of a JWT or a bare Base64URL payload segment, with readable times.",
    "ឌិកូដតែ payload (claims) នៃ JWT ឬផ្នែក payload Base64URL ជាមួយពេលវេលាអាចអាន។",
  ),
  purpose: P(
    "List the claims and show iat, nbf and exp as dates relative to now.",
    "រាយ claims ហើយបង្ហាញ iat, nbf និង exp ជាកាលបរិច្ឆេទធៀបនឹងពេលបច្ចុប្បន្ន។",
  ),
  whenToUse: P(
    "Use it to inspect claims when you do not have the key. The values are unverified.",
    "ប្រើដើម្បីពិនិត្យ claims ពេលអ្នកគ្មានកូនសោ។ តម្លៃទាំងនោះមិនទាន់បានផ្ទៀងផ្ទាត់។",
  ),
  useCase: P("See which scopes and audience an access token carries.", "មើលថា access token មាន scope និង audience អ្វីខ្លះ។"),
  options: tokenOnly,
  run: form((o) => {
    const s = segment(o, 1);
    const names = isObject(s.value) ? Object.keys(s.value) : [];
    return {
      verification: decodeOnly(),
      payload: s.value,
      claimNames: names,
      times: timeClaims(s.value, nowOf(o)),
      input: s.whole ? "full token" : "bare payload segment",
      isClaimsObject: isObject(s.value),
    };
  }),
  samples: [
    { token: FX_TOKENS.HS256, now: NOW },
    { token: FX_TOKENS.HS256.split(".")[1], now: NOW },
  ],
  related: "jwt-claims-extractor",
  limits: P(
    "Claims are unverified. Encrypted tokens (JWE) cannot be read here.",
    "claims មិនទាន់បានផ្ទៀងផ្ទាត់។ token ដែលបានអ៊ិនគ្រីប (JWE) មិនអាចអានទីនេះបានទេ។",
  ),
  verifyLabel: VERIFY_DECODE,
  verifyCommand: NODE_DECODE,
};

const EXPECT_BITS: Record<string, number> = { 64: 255, 114: 448 };
const signatureInspector: JwtTool = {
  nameKh: "កម្មវិធីពិនិត្យហត្ថលេខា JWT",
  family: "decode",
  overview: P(
    "Inspect the signature part: length, format and what size the algorithm expects. It does not verify anything.",
    "ពិនិត្យផ្នែកហត្ថលេខា៖ ប្រវែង ទម្រង់ និងទំហំដែលក្បួនរំពឹង។ វាមិនផ្ទៀងផ្ទាត់អ្វីទេ។",
  ),
  purpose: P(
    "Spot truncated, padded or wrong-format signatures, and estimate the RSA key size from the signature length.",
    "រកឃើញហត្ថលេខាដែលខ្លី មានការបំពេញ ឬទម្រង់ខុស និងប៉ាន់ស្មានទំហំកូនសោ RSA ពីប្រវែងហត្ថលេខា។",
  ),
  whenToUse: P(
    "Use it when verification fails with a size error, or to see r and s of an ES signature.",
    "ប្រើពេលការផ្ទៀងផ្ទាត់បរាជ័យដោយកំហុសទំហំ ឬដើម្បីមើល r និង s នៃហត្ថលេខា ES។",
  ),
  useCase: P(
    "Confirm that an ES256 signature is 64 bytes (r and s) and not DER encoded.",
    "បញ្ជាក់ថាហត្ថលេខា ES256 មាន 64 បៃ (r និង s) មិនមែនអ៊ិនកូដ DER។",
  ),
  options: [textarea("token", { required: true }), keyOptional],
  run: form((o) => {
    const t = parseCompact(tokenIn(o));
    const alg = typeof t.header.alg === "string" ? t.header.alg : "";
    const info = ALG_TABLE[alg];
    const n = t.signature.length;
    const notes: string[] = [];
    let expected: number | null = info?.sigBytes ?? null;
    let keyBits: number | null = null;
    const keyText = o.str("key", "", false, null, 100_000);
    if (info && (info.family === "RS" || info.family === "PS")) {
      keyBits = n * 8;
      notes.push(`An RSA signature is as long as the key modulus, so this one implies a ${keyBits}-bit key.`);
      if (keyText) {
        const j = selectKey(parseKeys(keyText, keyReadOf(o)), o.str("kid", "") || undefined).jwk;
        if (j.kty === "RSA") {
          const nb = b64uDecode(String(j.n), "n");
          expected = nb[0] === 0 ? nb.length - 1 : nb.length;
        } else notes.push(`The supplied key is ${j.kty}, not RSA.`);
      }
    }
    if (info?.family === "EdDSA") {
      expected = n === 114 ? 114 : 64;
      notes.push(n === 114 ? "114 bytes matches Ed448." : "64 bytes matches Ed25519.");
    }
    if (n === 0) notes.push("Empty signature: an unsecured token.");
    if (info && expected !== null && n !== expected && n !== 0) notes.push(`Expected ${expected} bytes for ${alg} but found ${n}.`);
    if (info?.family === "ES" || info?.family === "ES256K") {
      if (n > 0 && t.signature[0] === 0x30)
        notes.push("The first byte is 0x30: this looks like ASN.1 DER. JWS needs raw r||s (RFC 7515 A.3.1), so convert it.");
      if (n === expected) notes.push(`r and s are ${n / 2} bytes each.`);
    }
    const split =
      (info?.family === "ES" || info?.family === "ES256K") && n % 2 === 0 && n > 0
        ? { r: toHex(t.signature.slice(0, n / 2)), s: toHex(t.signature.slice(n / 2)) }
        : null;
    if (n === expected && EXPECT_BITS[n] === undefined) notes.push("The length matches the algorithm.");
    return {
      verification: decodeOnly(),
      algorithm: alg || null,
      signature: {
        bytes: n,
        bits: n * 8,
        base64url: t.signatureB64,
        hex: toHex(t.signature),
        expectedBytes: expected,
        lengthMatches: expected === null ? null : n === expected,
        ...(split ? { r: split.r, s: split.s } : {}),
        ...(keyBits ? { impliedRsaKeyBits: keyBits } : {}),
      },
      notes,
    };
  }),
  samples: [{ token: FX_TOKENS.ES256 }, { token: FX_TOKENS.RS256, key: FX_KEYS.rsa.publicPem }],
  related: "jwt-signature-validator",
  limits: P(
    "Reports sizes and encodings only. A correct length does not mean the signature is valid.",
    "រាយការណ៍តែទំហំ និងការអ៊ិនកូដ។ ប្រវែងត្រឹមត្រូវមិនមានន័យថាហត្ថលេខាត្រឹមត្រូវទេ។",
  ),
  verifyLabel: P("Count the signature bytes with Node.js", "រាប់បៃហត្ថលេខាដោយ Node.js"),
  verifyCommand: `node -e "console.log(Buffer.from(process.argv[1].split('.')[2],'base64url').length)" "$TOKEN"`,
};

const parser: JwtTool = {
  nameKh: "កម្មវិធីញែក Token JWT",
  family: "decode",
  overview: P(
    "Split a token into its three parts and show each part raw, decoded and measured, plus the exact signing input.",
    "បំបែក token ជាបីផ្នែក ហើយបង្ហាញផ្នែកនីមួយៗជាអក្សរដើម ឌិកូដ និងទំហំ រួមទាំងទិន្នន័យចុះហត្ថលេខាពិតប្រាកដ។",
  ),
  purpose: P("Show the structure of a token as a parser sees it.", "បង្ហាញរចនាសម្ព័ន្ធ token តាមអ្វីដែល parser ឃើញ។"),
  whenToUse: P("Use it to learn the format or to debug an encoding problem part by part.", "ប្រើដើម្បីរៀនទម្រង់ ឬដោះស្រាយបញ្ហាអ៊ិនកូដម្តងមួយផ្នែក។"),
  useCase: P(
    "Copy the exact signing input to reproduce an HMAC with openssl.",
    "ចម្លងទិន្នន័យចុះហត្ថលេខាពិតប្រាកដដើម្បីបង្កើត HMAC ឡើងវិញដោយ openssl។",
  ),
  options: tokenOnly,
  run: form((o) => {
    const t = parseCompact(tokenIn(o));
    const names = ["header", "payload", "signature"] as const;
    return {
      verification: decodeOnly(),
      parts: names.map((n, i) => ({
        name: n,
        base64url: t.parts[i],
        chars: t.parts[i].length,
        bytes: i === 0 ? t.headerText.length : i === 1 ? t.payloadBytes.length : t.signature.length,
        decoded: i === 0 ? t.header : i === 1 ? (t.payload ?? t.payloadText) : `${t.signature.length} signature bytes`,
      })),
      signingInput: new TextDecoder().decode(signingInput(t.parts[0], t.parts[1])),
      report: decodeReport(t, nowOf(o)).warnings,
      times: timeClaims(t.payload, nowOf(o)),
    };
  }),
  samples: [
    { token: FX_TOKENS.HS256, now: NOW },
    { token: FX_TOKENS.EdDSA, now: NOW },
  ],
  related: "jwt-token-viewer",
  limits: P(
    "Compact tokens only (three parts). Detached payloads and JWE need their own tools.",
    "តែ token ទម្រង់ចង្អៀត (បីផ្នែក)។ payload ដាច់ដោយឡែក និង JWE ត្រូវការឧបករណ៍ផ្សេង។",
  ),
  verifyLabel: P("Split the token in a shell", "បំបែក token ក្នុង shell"),
  verifyCommand: `printf '%s' "$TOKEN" | tr '.' '\\n'`,
};

const viewer: JwtTool = {
  nameKh: "កម្មវិធីមើល Token JWT",
  family: "decode",
  overview: P(
    "A readable text view of a token: header, payload, times and warnings, marked as not verified.",
    "ទិដ្ឋភាពអត្ថបទអាចអានបាននៃ token៖ header, payload, ពេលវេលា និងការព្រមាន ដោយសម្គាល់ថាមិនទាន់ផ្ទៀងផ្ទាត់។",
  ),
  purpose: P("Give a quick human-readable summary you can paste into a ticket.", "ផ្តល់សេចក្តីសង្ខេបអាចអានបានរហ័សដែលអ្នកអាចបិទភ្ជាប់ក្នុងសំបុត្រ។"),
  whenToUse: P(
    "Use it for reports and support tickets; for machine-readable output use the decoder.",
    "ប្រើសម្រាប់របាយការណ៍ និងសំបុត្រជំនួយ។ សម្រាប់លទ្ធផលម៉ាស៊ីនអាន ប្រើ decoder។",
  ),
  useCase: P(
    "Share what a token contains with a teammate without sending the raw token.",
    "ចែករំលែកអ្វីដែល token មានជាមួយមិត្តរួមការងារ ដោយមិនផ្ញើ token ដើម។",
  ),
  options: [...tokenOnly, num("indent", 2, 0, 8)],
  run: form((o) => {
    const now = nowOf(o);
    const r = decodeReport(tokenIn(o), now);
    const ind = o.int("indent", 2, 0, 8);
    const L = (en: string, kh: string) => pick([en, kh]);
    const lines = [
      L(
        "NOT VERIFIED: decoded only. The signature and claims were not checked.",
        "មិនបានផ្ទៀងផ្ទាត់៖ បានត្រឹមឌិកូដប៉ុណ្ណោះ។ ហត្ថលេខា និង claim មិនត្រូវបានត្រួតពិនិត្យទេ។",
      ),
      "",
      `${L("Algorithm", "ក្បួនដោះស្រាយ")}: ${r.signature.algorithm ?? L("(none)", "(គ្មាន)")}`,
      `${L("Signature", "ហត្ថលេខា")}: ${r.signature.present ? r.signature.bytes + L(" bytes", " បៃ") : L("empty", "ទទេ")}`,
      "",
      L("HEADER", "HEADER"),
      JSON.stringify(r.header, null, ind),
      "",
      L("PAYLOAD", "PAYLOAD"),
      JSON.stringify(r.payload, null, ind),
    ];
    const t = Object.entries(r.times);
    if (t.length)
      lines.push(
        "",
        L("TIMES", "ពេលវេលា"),
        ...t.map(([k, v]) => `  ${k}: ${v.utc ?? v.value} (${khSentence(v.relative ?? L("out of range", "ក្រៅដែនកំណត់"))})`),
      );
    if (r.warnings.length) lines.push("", L("WARNINGS", "ការព្រមាន"), ...r.warnings.map((w) => `  - ${khSentence(w)}`));
    return textOut(lines.join("\n") + "\n", "jwt-view.txt", { verified: "no" });
  }),
  samples: [
    { token: FX_TOKENS.HS256, now: NOW },
    { token: FX_TOKENS.none, now: NOW, indent: 4 },
  ],
  related: "jwt-token-parser",
  limits: P("Read-only text; it never checks the token.", "អត្ថបទសម្រាប់អានតែប៉ុណ្ណោះ។ វាមិនពិនិត្យ token ទេ។"),
  verifyLabel: VERIFY_DECODE,
  verifyCommand: NODE_DECODE,
};

// ---------------------------------------------------------------------------------------------- editor / formatter / comparison
function mergePatch(target: JsonObject, patch: JsonObject): JsonObject {
  const out: JsonObject = { ...target };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else if (isObject(v) && isObject(out[k])) out[k] = mergePatch(out[k] as JsonObject, v);
    else out[k] = v;
  }
  return out;
}

const editor: JwtTool = {
  nameKh: "កម្មវិធីកែ Token JWT",
  family: "decode",
  overview: P(
    "Change header or payload members of a token with a JSON merge patch, and re-sign with your key if you want a valid result.",
    "ផ្លាស់ប្តូរសមាជិក header ឬ payload នៃ token ដោយ JSON merge patch ហើយចុះហត្ថលេខាឡើងវិញដោយកូនសោប្រសិនបើចង់បានលទ្ធផលត្រឹមត្រូវ។",
  ),
  purpose: P(
    "Edit claims for testing. Without a key the original signature is kept, so the edited token is deliberately INVALID.",
    "កែ claims សម្រាប់ការសាកល្បង។ បើគ្មានកូនសោ ហត្ថលេខាដើមត្រូវបានរក្សា ដូច្នេះ token ដែលបានកែមិនត្រឹមត្រូវដោយចេតនា។",
  ),
  whenToUse: P(
    "Use it to test how your API reacts to a changed role, an expired exp or a tampered token.",
    "ប្រើដើម្បីសាកល្បងថា API ឆ្លើយតបយ៉ាងណាចំពោះតួនាទីផ្លាស់ប្តូរ exp ផុតកំណត់ ឬ token ត្រូវបានកែប្រែ។",
  ),
  useCase: P(
    "Change sub to admin without re-signing and confirm the API rejects the token.",
    "ប្តូរ sub ទៅ admin ដោយមិនចុះហត្ថលេខាឡើងវិញ ហើយបញ្ជាក់ថា API បដិសេធ token។",
  ),
  options: [
    textarea("token", { required: true }),
    textarea("headerEdit", {
      label: P("Header changes (JSON)", "ការផ្លាស់ប្តូរ Header (JSON)"),
      help: P(
        "A JSON merge patch for the header: set a member, or null to remove it.",
        "JSON merge patch សម្រាប់ header៖ កំណត់សមាជិក ឬ null ដើម្បីលុប។",
      ),
    }),
    textarea("payloadEdit", {
      label: P("Payload changes (JSON)", "ការផ្លាស់ប្តូរ Payload (JSON)"),
      help: P(
        "A JSON merge patch for the payload: set a claim, or null to remove it.",
        "JSON merge patch សម្រាប់ payload៖ កំណត់ claim ឬ null ដើម្បីលុប។",
      ),
    }),
    textarea("key"),
    encOpt,
    text("kid", ""),
  ],
  run: form(async (o) => {
    const t = parseCompact(tokenIn(o));
    const header = mergePatch(t.header, jsonObj(o.str("headerEdit", ""), "The header changes"));
    const base: JsonObject = isObject(t.payload) ? t.payload : failErr("notObject", { what: "The payload" });
    const payload = mergePatch(base, jsonObj(o.str("payloadEdit", ""), "The payload changes"));
    const warnings: string[] = [];
    const keyText = o.str("key", "", false, null, 100_000);
    let token: string;
    let resigned = false;
    if (keyText) {
      if (header.alg === "none") {
        token = unsecuredCompact(header, payload);
        warnings.push("alg is none: the result is an unsigned token.");
      } else {
        const k = selectKey(parseKeys(keyText, keyReadOf(o)), o.str("kid", "") || undefined);
        token = await signCompact(header, payload, k.jwk);
        resigned = true;
      }
    } else {
      token = `${b64uEncodeText(JSON.stringify(header))}.${b64uEncodeText(JSON.stringify(payload))}.${t.signatureB64}`;
      warnings.push(
        "No key given: the ORIGINAL signature was kept, so this edited token has an INVALID signature. That is what you want to test rejection.",
      );
    }
    return {
      token,
      resigned,
      signatureValid: resigned ? "valid for the key you supplied" : "invalid (original signature kept)",
      warnings,
      header,
      payload,
      verification: decodeOnly(),
    };
  }),
  samples: [
    { token: FX_TOKENS.HS256, payloadEdit: '{"sub":"admin"}' },
    { token: FX_TOKENS.HS256, headerEdit: '{"kid":"k2"}', payloadEdit: '{"scope":null,"role":"editor"}', key: FX_HS_SECRET },
  ],
  related: "jwt-token-formatter",
  limits: P(
    "Editing a token never makes it trusted. Re-signing is done with the key you paste; keep it a throwaway test key.",
    "ការកែ token មិនធ្វើឱ្យវាគួរទុកចិត្តទេ។ ការចុះហត្ថលេខាឡើងវិញប្រើកូនសោដែលអ្នកបិទភ្ជាប់៖ ប្រើកូនសោសាកល្បង។",
  ),
  verifyLabel: VERIFY_DECODE,
  verifyCommand: NODE_DECODE,
};

function sortDeep(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (isObject(v))
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, sortDeep(v[k])]),
    );
  return v;
}
const formatter: JwtTool = {
  nameKh: "កម្មវិធីរៀបចំទម្រង់ Token JWT",
  family: "decode",
  overview: P(
    "Pretty-print or compact the JSON inside a token, optionally sort keys, and optionally re-encode it.",
    "ធ្វើឱ្យ JSON ក្នុង token ស្អាត ឬតូច តម្រៀបគ្រាប់ចុច និងអ៊ិនកូដឡើងវិញតាមជម្រើស។",
  ),
  purpose: P(
    "Make header and payload easy to read or diff. Re-encoding changes the signed bytes and invalidates the signature.",
    "ធ្វើឱ្យ header និង payload ងាយអាន ឬប្រៀបធៀប។ ការអ៊ិនកូដឡើងវិញប្តូរបៃដែលបានចុះហត្ថលេខា ហើយធ្វើឱ្យហត្ថលេខាមិនត្រឹមត្រូវ។",
  ),
  whenToUse: P(
    "Use it before committing a fixture or comparing two tokens in a diff tool.",
    "ប្រើមុនរក្សាទុក fixture ឬប្រៀបធៀប token ពីរក្នុងឧបករណ៍ diff។",
  ),
  useCase: P(
    "Sort claims alphabetically so two similar tokens can be diffed line by line.",
    "តម្រៀប claims តាមអក្ខរក្រម ដើម្បីប្រៀបធៀប token ស្រដៀងគ្នាពីរបន្ទាត់ម្តងមួយ។",
  ),
  options: [
    textarea("token", { required: true }),
    num("indent", 2, 0, 8),
    bool("sortKeys", false, {
      label: P("Sort keys", "តម្រៀបគ្រាប់ចុច"),
      help: P("Sort object members alphabetically.", "តម្រៀបសមាជិក object តាមអក្ខរក្រម។"),
    }),
    bool("reencode", false, {
      label: P("Re-encode token", "អ៊ិនកូដ token ឡើងវិញ"),
      help: P(
        "Also output a token built from the formatted JSON. Its signature will be invalid.",
        "ក៏បង្ហាញ token ដែលបង្កើតពី JSON ដែលបានរៀបចំ។ ហត្ថលេខារបស់វានឹងមិនត្រឹមត្រូវ។",
      ),
    }),
  ],
  run: form((o) => {
    const t = parseCompact(tokenIn(o));
    const ind = o.int("indent", 2, 0, 8);
    const sort = o.bool("sortKeys", false);
    const fmt = (v: unknown) => JSON.stringify(sort ? sortDeep(v) : v, null, ind || undefined);
    const payload = t.payload ?? t.payloadText;
    const lines = [
      "// header",
      fmt(t.header),
      "// payload",
      typeof payload === "string" ? payload : fmt(payload),
      "// signature (not verified)",
      t.signatureB64,
    ];
    if (o.bool("reencode", false)) {
      const h = b64uEncodeText(JSON.stringify(sort ? sortDeep(t.header) : t.header));
      const p = b64uEncodeText(typeof payload === "string" ? payload : JSON.stringify(sort ? sortDeep(payload) : payload));
      lines.push("// re-encoded token: the signature no longer matches", `${h}.${p}.${t.signatureB64}`);
    }
    return textOut(lines.join("\n") + "\n", "jwt-formatted.txt", { verified: "no" });
  }),
  samples: [{ token: FX_TOKENS.HS256 }, { token: FX_TOKENS.RS256, indent: 4, sortKeys: true, reencode: true }],
  related: "jwt-token-comparison",
  limits: P(
    "Formatting is cosmetic. Never treat a re-encoded token as the original.",
    "ការរៀបចំទម្រង់គ្រាន់តែជារូបរាង។ កុំចាត់ទុក token ដែលអ៊ិនកូដឡើងវិញជាដើម។",
  ),
  verifyLabel: VERIFY_DECODE,
  verifyCommand: NODE_DECODE,
};

function diffObjects(a: JsonObject, b: JsonObject) {
  const added: string[] = [];
  const removed: string[] = [];
  const changed: { name: string; a: unknown; b: unknown }[] = [];
  const same: string[] = [];
  for (const k of Object.keys(a)) {
    if (!(k in b)) removed.push(k);
    else if (JSON.stringify(sortDeep(a[k])) !== JSON.stringify(sortDeep(b[k]))) changed.push({ name: k, a: a[k], b: b[k] });
    else same.push(k);
  }
  for (const k of Object.keys(b)) if (!(k in a)) added.push(k);
  return { added, removed, changed, unchanged: same };
}
const comparison: JwtTool = {
  nameKh: "កម្មវិធីប្រៀបធៀប Token JWT",
  family: "decode",
  overview: P(
    "Compare two tokens: which header members, claims and signature bytes are added, removed or changed.",
    "ប្រៀបធៀប token ពីរ៖ សមាជិក header claims និងបៃហត្ថលេខាណាត្រូវបានបន្ថែម លុប ឬផ្លាស់ប្តូរ។",
  ),
  purpose: P(
    "Find exactly what differs between an old and a new token, or a good and a rejected one.",
    "រកអ្វីដែលខុសគ្នាពិតប្រាកដរវាង token ចាស់និងថ្មី ឬ token ល្អនិងត្រូវបានបដិសេធ។",
  ),
  whenToUse: P(
    "Use it after a login change or key rotation to see what the issuer now emits.",
    "ប្រើបន្ទាប់ពីការផ្លាស់ប្តូរចូលប្រើ ឬការបង្វិលកូនសោ ដើម្បីមើលអ្វីដែលអ្នកចេញបញ្ចេញឥឡូវ។",
  ),
  useCase: P(
    "Compare a token that works with one that gets 401 to find the missing aud.",
    "ប្រៀបធៀប token ដែលដំណើរការជាមួយ token ដែលទទួល 401 ដើម្បីរក aud ដែលបាត់។",
  ),
  options: [textarea("token", { required: true }), textarea("token2", { required: true })],
  run: form((o) => {
    const a = parseCompact(tokenIn(o));
    const b = parseCompact(o.str("token2", null, true, null, MAX_TOKEN_CHARS)!);
    const pa = isObject(a.payload) ? a.payload : {};
    const pb = isObject(b.payload) ? b.payload : {};
    const h = diffObjects(a.header, b.header);
    const p = diffObjects(pa, pb);
    return {
      verification: decodeOnly(),
      identical: a.raw === b.raw,
      algorithm: { first: a.header.alg ?? null, second: b.header.alg ?? null, changed: a.header.alg !== b.header.alg },
      header: h,
      payload: p,
      signature: { sameBytes: toHex(a.signature) === toHex(b.signature), firstBytes: a.signature.length, secondBytes: b.signature.length },
      summary: `${h.added.length + h.removed.length + h.changed.length} header and ${p.added.length + p.removed.length + p.changed.length} payload differences`,
    };
  }),
  samples: [
    { token: FX_TOKENS.HS256, token2: FX_TOKENS.minimal },
    { token: FX_TOKENS.HS256, token2: FX_TOKENS.RS256 },
  ],
  related: "jwt-claims-comparison",
  limits: P(
    "Compares top-level members by value. It does not say which token is valid.",
    "ប្រៀបធៀបសមាជិកកម្រិតកំពូលតាមតម្លៃ។ វាមិនប្រាប់ថា token ណាត្រឹមត្រូវទេ។",
  ),
  verifyLabel: P("Diff two decoded payloads", "ប្រៀបធៀប payload ដែលបានឌិកូដពីរ"),
  verifyCommand: `diff <(node -e "console.log(JSON.stringify(JSON.parse(Buffer.from(process.argv[1].split('.')[1],'base64url')),null,1))" "$A") <(node -e "console.log(JSON.stringify(JSON.parse(Buffer.from(process.argv[1].split('.')[1],'base64url')),null,1))" "$B")`,
};

const LIMITS = [
  { name: "Cookie value (browser limit 4096 bytes per cookie, name and attributes included)", bytes: 4096 },
  { name: "HTTP header line (common 8 KB limit: nginx large_client_header_buffers, Apache LimitRequestFieldSize 8190)", bytes: 8190 },
  { name: "URL query string (practical safe limit ~2000)", bytes: 2000 },
];
const sizeCalc: JwtTool = {
  nameKh: "កម្មវិធីគណនាទំហំ Token JWT",
  family: "decode",
  overview: P(
    "Measure a token: characters and bytes per part, Base64URL overhead and whether it fits in a cookie, header or URL.",
    "វាស់ token៖ តួអក្សរ និងបៃក្នុងមួយផ្នែក ការបន្ថែម Base64URL និងថាតើវាសមក្នុង cookie header ឬ URL ឬអត់។",
  ),
  purpose: P(
    "Show which claims make the token big, so you can trim it before it hits a 4 KB cookie or 8 KB header limit.",
    "បង្ហាញ claims ណាធ្វើឱ្យ token ធំ ដើម្បីកាត់បន្ថយមុនវាលើសដែនកំណត់ cookie 4 KB ឬ header 8 KB។",
  ),
  whenToUse: P(
    "Use it when users get 431 or 400 errors, or when sessions silently fail in cookies.",
    "ប្រើពេលអ្នកប្រើទទួលកំហុស 431 ឬ 400 ឬនៅពេលសម័យបរាជ័យស្ងាត់ៗក្នុង cookie។",
  ),
  useCase: P(
    "Find that a 200-element roles array costs 3 KB and move it to a lookup.",
    "រកឃើញថា array roles 200 ធាតុចំណាយ 3 KB ហើយផ្លាស់ទៅស្វែងរកវិញ។",
  ),
  options: [
    textarea("token", { required: true }),
    text("cookieName", "session", {
      label: P("Cookie name", "ឈ្មោះ cookie"),
      help: P("Name counted toward the 4096 byte cookie limit.", "ឈ្មោះដែលរាប់បញ្ចូលក្នុងដែនកំណត់ cookie 4096 បៃ។"),
    }),
  ],
  run: form((o) => {
    const t = parseCompact(tokenIn(o));
    const raw = t.raw.length;
    const cookie = utf8(o.str("cookieName", "session") ?? "session").length + 1 + raw;
    const authorizationHeaderBytes = utf8(`Authorization: Bearer ${t.raw}`).length;
    const headerBytes = utf8(t.headerText).length;
    const claims = isObject(t.payload)
      ? Object.entries(t.payload)
          .map(([k, v]) => ({ claim: k, jsonBytes: utf8(`${JSON.stringify(k)}:${JSON.stringify(v)}`).length }))
          .sort((x, y) => y.jsonBytes - x.jsonBytes)
          .slice(0, 10)
      : [];
    const decoded = headerBytes + t.payloadBytes.length + t.signature.length;
    return {
      verification: decodeOnly(),
      characters: raw,
      bytes: utf8(t.raw).length,
      parts: {
        header: { chars: t.parts[0].length, decodedBytes: headerBytes },
        payload: { chars: t.parts[1].length, decodedBytes: t.payloadBytes.length },
        signature: { chars: t.parts[2].length, decodedBytes: t.signature.length },
      },
      base64urlOverheadPercent: decoded ? Math.round(((raw - 2 - decoded) / decoded) * 1000) / 10 : 0,
      authorizationHeaderBytes,
      fits: LIMITS.map((l) => {
        const usedBytes = l.bytes === 4096 ? cookie : l.bytes === 8190 ? authorizationHeaderBytes : raw;
        return { limit: l.name, limitBytes: l.bytes, usedBytes, fits: usedBytes <= l.bytes };
      }),
      largestClaims: claims,
    };
  }),
  samples: [{ token: FX_TOKENS.HS256 }, { token: FX_TOKENS.RS256, cookieName: "access_token" }],
  related: "jwt-token-structure-validator",
  limits: P(
    "The limits listed are common defaults; your servers and proxies may differ.",
    "ដែនកំណត់ដែលបានរាយគឺជាលំនាំដើមទូទៅ។ ម៉ាស៊ីនមេរបស់អ្នកអាចខុសគ្នា។",
  ),
  verifyLabel: P("Count the characters of the token", "រាប់តួអក្សរនៃ token"),
  verifyCommand: `printf '%s' "$TOKEN" | wc -c`,
};

// ---------------------------------------------------------------------------------------------- base64url
const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const b64tool: JwtTool = {
  nameKh: "កម្មវិធីអ៊ិនកូដ / ឌិកូដ Base64URL",
  family: "decode",
  overview: P(
    "Encode text or hex to Base64URL (RFC 4648 section 5, no padding), decode it back, or validate a Base64URL string.",
    "អ៊ិនកូដអត្ថបទ ឬ hex ទៅ Base64URL (RFC 4648 ផ្នែក 5 គ្មាន padding) ឌិកូដត្រឡប់ ឬផ្ទៀងផ្ទាត់ខ្សែ Base64URL។",
  ),
  purpose: P(
    "Handle the encoding every JWT part uses, with strict rules by default.",
    "ដោះស្រាយការអ៊ិនកូដដែលផ្នែក JWT ទាំងអស់ប្រើ ដោយច្បាប់តឹងរ៉ឹងតាមលំនាំដើម។",
  ),
  whenToUse: P(
    "Use it to hand-craft or inspect a JWT segment, or to find why a decoder rejects a string.",
    "ប្រើដើម្បីបង្កើត ឬពិនិត្យផ្នែក JWT ដោយដៃ ឬរកមូលហេតុដែល decoder បដិសេធខ្សែអក្សរ។",
  ),
  useCase: P('Encode {"alg":"HS256"} to eyJhbGciOiJIUzI1NiJ9.', 'អ៊ិនកូដ {"alg":"HS256"} ទៅ eyJhbGciOiJIUzI1NiJ9។'),
  options: [
    select("mode", ["encode", "decode", "validate"], "encode", {
      label: P("Mode", "របៀប"),
      help: P("Encode text, decode Base64URL, or only validate it.", "អ៊ិនកូដអត្ថបទ ឌិកូដ Base64URL ឬគ្រាន់តែផ្ទៀងផ្ទាត់។"),
    }),
    textarea("input", {
      required: true,
      label: P("Input", "ទិន្នន័យបញ្ចូល"),
      help: P("The text, hex or Base64URL to process.", "អត្ថបទ hex ឬ Base64URL ដែលត្រូវដំណើរការ។"),
    }),
    select("inputFormat", ["text", "hex"], "text", {
      label: P("Input format (encode)", "ទម្រង់បញ្ចូល (អ៊ិនកូដ)"),
      help: P("Read the input as UTF-8 text or as hexadecimal bytes when encoding.", "អានទិន្នន័យបញ្ចូលជាអត្ថបទ UTF-8 ឬបៃ hexadecimal ពេលអ៊ិនកូដ។"),
    }),
    select("outputFormat", ["text", "hex", "json"], "text", {
      label: P("Output format (decode)", "ទម្រង់លទ្ធផល (ឌិកូដ)"),
      help: P("Show decoded bytes as UTF-8 text, hex, or pretty JSON.", "បង្ហាញបៃដែលបានឌិកូដជាអត្ថបទ UTF-8 hex ឬ JSON ស្អាត។"),
    }),
    bool("strict", true, {
      label: P("Strict Base64URL", "Base64URL តឹងរ៉ឹង"),
      help: P(
        "Reject padding, + and / (standard Base64). Untick to accept them.",
        "បដិសេធ padding, + និង / (Base64 ស្តង់ដារ)។ ដោះធីកដើម្បីទទួលយក។",
      ),
    }),
  ],
  run: form((o) => {
    const mode = o.choice("mode", ["encode", "decode", "validate"] as const, "encode");
    const input = o.str("input", null, true, null, MAX_TOKEN_CHARS)!;
    if (input.includes("\u0000")) failErr("badOption", { name: "input", reason: "contains a NUL character" });
    const strict = o.bool("strict", true);
    if (mode === "encode") {
      if (LONE.test(input)) failErr("badOption", { name: "input", reason: "contains a lone surrogate, which is not valid Unicode text" });
      const bytes = o.choice("inputFormat", ["text", "hex"] as const, "text") === "hex" ? fromHex(input) : utf8(input);
      if (!bytes) return failErr("badOption", { name: "input", reason: "is not valid hexadecimal" });
      return textOut(b64uEncode(bytes), "base64url.txt", { inputBytes: bytes.length });
    }
    const s = input.trim();
    const bytes = strict
      ? (() => {
          try {
            return b64uDecode(s, "Input");
          } catch (e) {
            if (mode === "validate") return null;
            throw e;
          }
        })()
      : b64Any(s);
    if (mode === "validate") {
      const ok = strict ? bytes !== null : b64Any(s) !== null;
      return {
        valid: ok,
        strict,
        ...(ok
          ? { decodedBytes: (bytes ?? b64Any(s))!.length }
          : { problem: strict ? "not strict Base64URL (no padding, no + or /, valid length)" : "not Base64 or Base64URL" }),
      };
    }
    if (!bytes) return failErr("badB64", { what: "Input", reason: "is not valid Base64 or Base64URL" });
    const fmt = o.choice("outputFormat", ["text", "hex", "json"] as const, "text");
    if (fmt === "hex") return textOut(toHex(bytes), "decoded.hex", { bytes: bytes.length });
    const str = strictUtf8(bytes);
    if (str === null) return failErr("badOption", { name: "outputFormat", reason: "the decoded bytes are not UTF-8 text; choose hex" });
    return new TextOut(fmt === "json" ? JSON.stringify(parseJson(str, "The decoded text"), null, 2) : str, "decoded.txt", "text/plain", {
      bytes: bytes.length,
    });
  }),
  samples: [
    { mode: "encode", input: '{"alg":"HS256","typ":"JWT"}' },
    { mode: "decode", input: FX_TOKENS.HS256.split(".")[1], outputFormat: "json" },
  ],
  related: "jwt-token-parser",
  limits: P(
    "Handles up to 1,000,000 characters. Base64URL is an encoding, not encryption: it hides nothing.",
    "គ្រប់គ្រងរហូតដល់ 1,000,000 តួអក្សរ។ Base64URL គឺជាការអ៊ិនកូដ មិនមែនការអ៊ិនគ្រីបទេ៖ វាមិនលាក់អ្វីទេ។",
  ),
  verifyLabel: P("Encode with openssl", "អ៊ិនកូដដោយ openssl"),
  verifyCommand: `printf '%s' '{"alg":"HS256","typ":"JWT"}' | openssl base64 -A | tr '+/' '-_' | tr -d '='`,
};

export const decodeTools: Record<string, JwtTool> = {
  "jwt-encoder": encoder,
  "jwt-decoder": decoder,
  "jwt-generator": generator,
  "jwt-header-decoder": headerDecoder,
  "jwt-payload-decoder": payloadDecoder,
  "jwt-signature-inspector": signatureInspector,
  "jwt-token-parser": parser,
  "jwt-token-viewer": viewer,
  "jwt-token-editor": editor,
  "jwt-token-formatter": formatter,
  "jwt-token-comparison": comparison,
  "jwt-token-size-calculator": sizeCalc,
  "jwt-base64url-encoder-decoder": b64tool,
};
