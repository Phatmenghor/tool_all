/* URL Tools: signed URLs, URL signatures, expiry calculation and the security checklist.
 * HMAC and AWS Signature V4 run locally with WebCrypto. The secret is read from a password field, never written to the output and never stored. */
import type { Opts } from "../../shared/opts";
import { bo, fail, mk, nu, perLine, pw, se, tx, type Pair } from "../core/b-kit";
import {
  awsEncode,
  formatAmzDate,
  fromBase64Url,
  fromHex,
  hmac,
  parseAmzDate,
  sigV4Presign,
  timingSafeEqual,
  toBase64Url,
  toHex,
  type HmacHash,
} from "../core/b-sign";
import { out, type UrlTool } from "../core/spec";

const SECRET: Pair = [
  "Secret key. It stays in this browser tab, is never added to the output and is not stored in history.",
  "សោសម្ងាត់។ វានៅក្នុងផ្ទាំងកម្មវិធីរុករកនេះ មិនត្រូវបានបន្ថែមក្នុងលទ្ធផល ហើយមិនត្រូវបានរក្សាទុកក្នុងប្រវត្តិទេ។",
];
const HASHES = ["SHA-256", "SHA-384", "SHA-512"];
const ENCODINGS = ["hex", "base64url"];

const SIGN_LIMIT: Pair = [
  "HMAC signing with a shared secret proves who holds the secret, not who the user is, and a signed link works for anyone who has it until it expires. The canonical string used here is this tool's own documented format (method, host, path, sorted query), so it only verifies against code that builds the same string. Keep real secrets out of shared screens.",
  "ការចុះហត្ថលេខា HMAC ដោយសោចែករំលែកបញ្ជាក់ថានរណាកាន់សម្ងាត់ មិនមែនអ្នកប្រើជានរណាទេ ហើយតំណដែលបានចុះហត្ថលេខាដំណើរការសម្រាប់អ្នកដែលមានវារហូតដល់ផុតកំណត់។ chain canonical ដែលប្រើនៅទីនេះជាទម្រង់ឯកសាររបស់ឧបករណ៍នេះ (method host path query តម្រៀប) ដូច្នេះវាផ្ទៀងផ្ទាត់បានតែជាមួយកូដដែលបង្កើត string ដូចគ្នា។ កុំដាក់សម្ងាត់ពិតលើអេក្រង់ចែករំលែក។",
];

const hashOf = (o: Opts): HmacHash => o.choice("algorithm", HASHES as ["SHA-256"], "SHA-256") as HmacHash;

function secretOf(o: Opts): string {
  const s = o.str("secret", "") ?? "";
  if (!s) fail("bNeedSecret");
  return s;
}

function parseTime(v: string | null, fallback: number): number {
  if (!v) return fallback;
  const t = /^\d+$/.test(v) ? Number(v) * (v.length > 11 ? 1 : 1000) : Date.parse(v);
  if (Number.isNaN(t)) fail("bBadTime", { value: v });
  return t;
}

/** The canonical string signed by the generic HMAC scheme: METHOD, host, path and the sorted query without the signature parameter. */
export function canonical(method: string, u: URL, sigParam: string): string {
  const q = [...u.searchParams.entries()]
    .filter(([k]) => k !== sigParam)
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1));
  return [method.toUpperCase(), u.host.toLowerCase(), u.pathname, q.map(([k, v]) => `${awsEncode(k)}=${awsEncode(v)}`).join("&")].join(
    "\n",
  );
}

const enc = (b: Uint8Array, e: string): string => (e === "hex" ? toHex(b) : toBase64Url(b));
const dec = (s: string, e: string): Uint8Array | null => (e === "hex" ? fromHex(s) : fromBase64Url(s));

function webUrl(text: string): URL {
  const s = text.trim().split(/\r?\n/)[0] ?? "";
  try {
    const u = new URL(s);
    if (!/^https?:$/.test(u.protocol)) fail("bNeedWebUrl");
    return u;
  } catch {
    return fail("bNeedWebUrl");
  }
}

const commonOpts = [
  pw("secret", SECRET),
  se("scheme", ["hmac", "aws-sigv4-s3"], "hmac", [
    "hmac is this tool's generic HMAC scheme; aws-sigv4-s3 is an S3-style presigned URL (query string authentication).",
    "hmac ជារបៀប HMAC ទូទៅរបស់ឧបករណ៍នេះ។ aws-sigv4-s3 ជា presigned URL បែប S3 (query string authentication)។",
  ]),
  se("algorithm", HASHES, "SHA-256", [
    "HMAC hash for the generic scheme (SigV4 always uses SHA-256).",
    "hash HMAC សម្រាប់របៀបទូទៅ (SigV4 ប្រើ SHA-256 ជានិច្ច)។",
  ]),
  se("encoding", ENCODINGS, "hex", ["How the generic signature is written.", "របៀបសរសេរហត្ថលេខាទូទៅ។"]),
  tx("method", "GET", ["HTTP method included in the signed string.", "HTTP method ដែលរួមក្នុង string ចុះហត្ថលេខា។"]),
  tx("expiresParam", "expires", ["Query parameter that holds the expiry (Unix seconds).", "ប៉ារ៉ាម៉ែត្រ query ដែលផ្ទុកពេលផុតកំណត់ (Unix វិនាទី)។"]),
  tx("signatureParam", "signature", ["Query parameter that holds the signature.", "ប៉ារ៉ាម៉ែត្រ query ដែលផ្ទុកហត្ថលេខា។"]),
  tx("accessKeyId", "", [
    "SigV4 only: access key id (public part of the credential).",
    "SigV4 តែប៉ុណ្ណោះ៖ access key id (ផ្នែកសាធារណៈនៃព័ត៌មានសម្គាល់)។",
  ]),
  tx("region", "us-east-1", ["SigV4 only: AWS region.", "SigV4 តែប៉ុណ្ណោះ៖ តំបន់ AWS។"]),
  tx("service", "s3", ["SigV4 only: service name in the credential scope.", "SigV4 តែប៉ុណ្ណោះ៖ ឈ្មោះសេវាក្នុង credential scope។"]),
];

export const securitySignTools: Record<string, UrlTool> = {
  "signed-url-generator": mk({
    kh: "កម្មវិធីបង្កើត URL ចុះហត្ថលេខា",
    ov: [
      "Adds an expiry and an HMAC signature to a URL (generic scheme) or builds an AWS Signature V4 presigned S3 URL, locally with WebCrypto, and shows the exact string that was signed.",
      "បន្ថែមពេលផុតកំណត់ និងហត្ថលេខា HMAC ទៅ URL (របៀបទូទៅ) ឬបង្កើត presigned URL S3 របស់ AWS Signature V4 ក្នុងកុំព្យូទ័រដោយ WebCrypto ហើយបង្ហាញ string ដែលបានចុះហត្ថលេខាយ៉ាងពិតប្រាកដ។",
    ],
    use: [
      "Use it to prototype expiring download links and to check your own signing code against a known result.",
      "ប្រើដើម្បីធ្វើគំរូតំណទាញយកដែលផុតកំណត់ និងពិនិត្យកូដចុះហត្ថលេខារបស់អ្នកជាមួយលទ្ធផលស្គាល់។",
    ],
    lim: [
      `${SIGN_LIMIT[0]} The SigV4 mode signs only the host header with an unsigned payload for GET-style presigning and is checked against the AWS documentation example.`,
      `${SIGN_LIMIT[1]} របៀប SigV4 ចុះហត្ថលេខាតែ header host ជាមួយ payload មិនចុះហត្ថលេខា ហើយត្រូវបានពិនិត្យជាមួយឧទាហរណ៍ឯកសារ AWS។`,
    ],
    opts: [
      ...commonOpts,
      tx("issuedAt", "", [
        "Signing time (ISO 8601 or Unix seconds); empty means now.",
        "ពេលចុះហត្ថលេខា (ISO 8601 ឬ Unix វិនាទី) ទទេមានន័យថាឥឡូវ។",
      ]),
      nu("expiresIn", 3600, 1, 604800, ["Lifetime in seconds (up to 7 days).", "អាយុជាវិនាទី (រហូតដល់ ៧ ថ្ងៃ)។"]),
      bo("showCanonical", false, ["Also show the signed string.", "បង្ហាញ string ដែលបានចុះហត្ថលេខាផងដែរ។"]),
    ],
    s: [
      {
        input: "https://files.example.com/reports/q1.pdf?download=1",
        secret: "demo-secret-key",
        issuedAt: "2025-01-01T00:00:00Z",
        expiresIn: 600,
        showCanonical: true,
      },
      {
        input: "https://examplebucket.s3.amazonaws.com/test.txt",
        scheme: "aws-sigv4-s3",
        secret: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
        accessKeyId: "AKIAIOSFODNN7EXAMPLE",
        region: "us-east-1",
        issuedAt: "2013-05-24T00:00:00Z",
        expiresIn: 86400,
      },
    ],
    rel: ["signed-url-validator", "url-signature-generator", "url-expiration-calculator"],
    refs: ["aws-sigv4", "aws-presigned", "rfc3986"],
    sensitive: true,
    run: async (o: Opts, text: string) => {
      const u = webUrl(text);
      const secret = secretOf(o);
      const issued = parseTime(o.str("issuedAt", ""), Date.now());
      const ttl = o.int("expiresIn", 3600, 1, 604800);
      const method = (o.str("method", "GET") ?? "GET").toUpperCase();
      if (o.choice("scheme", ["hmac", "aws-sigv4-s3"] as const, "hmac") === "aws-sigv4-s3") {
        const key = o.str("accessKeyId", "") ?? "";
        if (!key) fail("bNeedAccessKey");
        const extra = [...u.searchParams.entries()];
        const r = await sigV4Presign({
          method,
          host: u.host,
          path: u.pathname,
          region: o.str("region", "us-east-1") ?? "us-east-1",
          service: o.str("service", "s3") ?? "s3",
          accessKeyId: key,
          secretKey: secret,
          amzDate: formatAmzDate(issued),
          expires: ttl,
          extraQuery: extra,
        });
        const url = `${u.origin}${u.pathname}?${r.query}`;
        return out(url, "signed-url.txt", {
          scheme: "aws-sigv4-s3",
          expiresAt: new Date(issued + ttl * 1000).toISOString(),
          ...(o.bool("showCanonical") ? { canonicalRequest: r.canonicalRequest, stringToSign: r.stringToSign } : {}),
        });
      }
      const expiresParam = o.str("expiresParam", "expires") ?? "expires";
      const sigParam = o.str("signatureParam", "signature") ?? "signature";
      u.searchParams.delete(sigParam);
      u.searchParams.set(expiresParam, String(Math.floor(issued / 1000) + ttl));
      const str = canonical(method, u, sigParam);
      const sig = enc(await hmac(hashOf(o), secret, str), o.choice("encoding", ENCODINGS as ["hex"], "hex"));
      u.searchParams.set(sigParam, sig);
      return out(u.href, "signed-url.txt", {
        scheme: "hmac",
        algorithm: hashOf(o),
        expiresAt: new Date((Math.floor(issued / 1000) + ttl) * 1000).toISOString(),
        ...(o.bool("showCanonical") ? { signedString: str } : {}),
      });
    },
  }),
  "signed-url-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ URL ចុះហត្ថលេខា",
    ov: [
      "Recomputes the signature of a signed URL and compares it in constant time, then checks the expiry, and says separately whether the signature, the expiry or the format failed.",
      "គណនាហត្ថលេខានៃ URL ចុះហត្ថលេខាឡើងវិញ ហើយប្រៀបធៀបក្នុងពេលថេរ បន្ទាប់មកពិនិត្យការផុតកំណត់ ហើយប្រាប់ដោយឡែកថាហត្ថលេខា ការផុតកំណត់ ឬទម្រង់បរាជ័យ។",
    ],
    use: [
      "Use it to debug why a signed link is rejected: wrong secret, changed query, or expired.",
      "ប្រើដើម្បីរកមូលហេតុដែលតំណចុះហត្ថលេខាត្រូវបដិសេធ៖ សោខុស query ផ្លាស់ប្តូរ ឬផុតកំណត់។",
    ],
    lim: [
      `${SIGN_LIMIT[0]} The check uses the clock you give (or this device's clock), which may differ from the server's.`,
      `${SIGN_LIMIT[1]} ការពិនិត្យប្រើម៉ោងដែលអ្នកផ្តល់ (ឬម៉ោងឧបករណ៍នេះ) ដែលអាចខុសពីម៉ាស៊ីនមេ។`,
    ],
    opts: [
      ...commonOpts,
      tx("now", "", [
        "Time used for the expiry check (ISO 8601 or Unix seconds); empty means now.",
        "ពេលវេលាសម្រាប់ពិនិត្យការផុតកំណត់ (ISO 8601 ឬ Unix វិនាទី) ទទេមានន័យថាឥឡូវ។",
      ]),
    ],
    s: [
      {
        input: "https://files.example.com/reports/q1.pdf?download=1&expires=1735689000&signature=00",
        secret: "demo-secret-key",
        now: "2025-01-01T00:00:00Z",
      },
      {
        input:
          "https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404",
        secret: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
        now: "2013-05-24T12:00:00Z",
      },
    ],
    rel: ["signed-url-generator", "url-signature-validator", "url-expiration-calculator"],
    refs: ["aws-sigv4", "aws-presigned", "rfc3986"],
    sensitive: true,
    run: async (o: Opts, text: string) => {
      const u = webUrl(text);
      const secret = secretOf(o);
      const now = parseTime(o.str("now", ""), Date.now());
      const isV4 = u.searchParams.has("X-Amz-Signature");
      if (isV4) {
        const q = u.searchParams;
        const cred = (q.get("X-Amz-Credential") ?? "").split("/");
        const date = q.get("X-Amz-Date") ?? "";
        const start = parseAmzDate(date);
        const ttl = Number(q.get("X-Amz-Expires") ?? "");
        if (cred.length < 5 || start === null || !Number.isFinite(ttl))
          return {
            scheme: "aws-sigv4-s3",
            format: "invalid",
            failed: "format",
            detail: "X-Amz-Credential, X-Amz-Date or X-Amz-Expires is missing or malformed",
          };
        const extra = [...q.entries()]
          .filter(([k]) => !k.startsWith("X-Amz-") || k === "X-Amz-Security-Token")
          .filter(([k]) => k !== "X-Amz-Security-Token");
        const r = await sigV4Presign({
          method: o.str("method", "GET") ?? "GET",
          host: u.host,
          path: u.pathname,
          region: cred[2],
          service: cred[3],
          accessKeyId: cred[0],
          secretKey: secret,
          amzDate: date,
          expires: ttl,
          sessionToken: q.get("X-Amz-Security-Token") ?? undefined,
          extraQuery: extra,
          signedHeaders: q.get("X-Amz-SignedHeaders") ?? "host",
        });
        const given = fromHex(q.get("X-Amz-Signature") ?? "");
        const sigOk = given !== null && timingSafeEqual(given, fromHex(r.signature)!);
        const expires = start + ttl * 1000;
        const expired = now > expires;
        return {
          scheme: "aws-sigv4-s3",
          signatureValid: sigOk,
          expired,
          expiresAt: new Date(expires).toISOString(),
          checkedAt: new Date(now).toISOString(),
          result: sigOk && !expired ? "valid" : "invalid",
          failed: !sigOk ? "signature" : expired ? "expiry" : null,
          accessKeyId: cred[0],
          region: cred[2],
          service: cred[3],
        };
      }
      const expiresParam = o.str("expiresParam", "expires") ?? "expires";
      const sigParam = o.str("signatureParam", "signature") ?? "signature";
      const sigText = u.searchParams.get(sigParam);
      const expRaw = u.searchParams.get(expiresParam);
      if (!sigText || !expRaw || !/^\d+$/.test(expRaw))
        return {
          scheme: "hmac",
          failed: "format",
          result: "invalid",
          detail: `The URL needs a ${sigParam} and a numeric ${expiresParam} parameter`,
        };
      const encoding = o.choice("encoding", ENCODINGS as ["hex"], "hex");
      const expected = await hmac(hashOf(o), secret, canonical(o.str("method", "GET") ?? "GET", u, sigParam));
      const given = dec(sigText, encoding);
      const sigOk = given !== null && timingSafeEqual(given, expected);
      const expires = Number(expRaw) * 1000;
      const expired = now > expires;
      return {
        scheme: "hmac",
        algorithm: hashOf(o),
        signatureValid: sigOk,
        expired,
        expiresAt: new Date(expires).toISOString(),
        checkedAt: new Date(now).toISOString(),
        result: sigOk && !expired ? "valid" : "invalid",
        failed: !sigOk ? "signature" : expired ? "expiry" : null,
      };
    },
  }),
};

// ------------------------------------------------------------------------------------------------- signatures of plain text
const sigOpts = [
  pw("secret", SECRET),
  se("algorithm", HASHES, "SHA-256", ["HMAC hash function.", "អនុគមន៍ hash HMAC។"]),
  se("encoding", ENCODINGS, "hex", ["How the signature is written.", "របៀបសរសេរហត្ថលេខា។"]),
  se("canonicalize", ["none", "url-sorted-query"], "none", [
    "none signs the text exactly as typed; url-sorted-query sorts the query parameters and drops the fragment first, so parameter order does not matter.",
    "none ចុះហត្ថលេខាអត្ថបទដូចបានវាយ។ url-sorted-query តម្រៀបប៉ារ៉ាម៉ែត្រ query ហើយលុប fragment មុន ដូច្នេះលំដាប់ប៉ារ៉ាម៉ែត្រមិនសំខាន់។",
  ]),
];

function canonText(text: string, mode: string): string {
  if (mode === "none") return text.replace(/\r?\n$/, "");
  try {
    const u = new URL(text.trim());
    u.hash = "";
    u.searchParams.sort();
    return u.href;
  } catch {
    return fail("bNeedWebUrl");
  }
}

Object.assign(securitySignTools, {
  "url-signature-generator": mk({
    kh: "កម្មវិធីបង្កើតហត្ថលេខា URL",
    ov: [
      "Creates an HMAC (SHA-256, 384 or 512) signature of a URL or any string with a secret, as hex or Base64URL, optionally after sorting the query parameters.",
      "បង្កើតហត្ថលេខា HMAC (SHA-256 384 ឬ 512) នៃ URL ឬ string ណាមួយជាមួយសម្ងាត់ ជា hex ឬ Base64URL ដោយជ្រើសរើសតម្រៀបប៉ារ៉ាម៉ែត្រ query មុន។",
    ],
    use: [
      "Use it to produce or cross-check a signature for webhooks, callbacks and API request signing.",
      "ប្រើដើម្បីបង្កើត ឬផ្ទៀងផ្ទាត់ហត្ថលេខាសម្រាប់ webhook callback និងការចុះហត្ថលេខាសំណើ API។",
    ],
    lim: SIGN_LIMIT,
    opts: sigOpts,
    s: [
      { input: "https://api.example.com/hook?b=2&a=1", secret: "demo-secret", canonicalize: "url-sorted-query" },
      {
        input: "https://api.example.com/hook?a=1&b=2",
        secret: "demo-secret",
        canonicalize: "url-sorted-query",
        algorithm: "SHA-512",
        encoding: "base64url",
      },
    ],
    rel: ["url-signature-validator", "signed-url-generator"],
    refs: ["aws-sigv4", "rfc3986"],
    sensitive: true,
    run: async (o: Opts, text: string) => {
      const s = canonText(text, o.choice("canonicalize", ["none", "url-sorted-query"] as const, "none"));
      const sig = enc(await hmac(hashOf(o), secretOf(o), s), o.choice("encoding", ENCODINGS as ["hex"], "hex"));
      return out(sig, "signature.txt", { algorithm: hashOf(o), signedString: s, signatureLength: sig.length });
    },
  }),
  "url-signature-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ហត្ថលេខា URL",
    ov: [
      "Recomputes the HMAC of a URL or string and compares it with the signature you give, in constant time, reporting match or mismatch and a likely reason when the formats differ.",
      "គណនា HMAC នៃ URL ឬ string ឡើងវិញ ហើយប្រៀបធៀបជាមួយហត្ថលេខាដែលអ្នកផ្តល់ក្នុងពេលថេរ រាយការណ៍ត្រូវ ឬមិនត្រូវ និងមូលហេតុដែលអាចកើតមានពេលទម្រង់ខុសគ្នា។",
    ],
    use: ["Use it to verify callbacks and webhook URLs you received.", "ប្រើដើម្បីផ្ទៀងផ្ទាត់ callback និង URL webhook ដែលអ្នកទទួល។"],
    lim: SIGN_LIMIT,
    opts: [
      ...sigOpts,
      tx("signature", "", [
        "The signature to check (hex or Base64URL, matching the chosen encoding).",
        "ហត្ថលេខាត្រូវពិនិត្យ (hex ឬ Base64URL តាមការអ៊ិនកូដដែលបានជ្រើស)។",
      ]),
    ],
    s: [
      { input: "https://api.example.com/hook?b=2&a=1", secret: "demo-secret", canonicalize: "url-sorted-query", signature: "0000" },
      { input: "hello", secret: "key", signature: "9307b3b915efb5171ff14d8cb55fbcc798c6c0ef1456d66ded1a6aa723a58b7b" },
    ],
    rel: ["url-signature-generator", "signed-url-validator"],
    refs: ["aws-sigv4", "rfc3986"],
    sensitive: true,
    run: async (o: Opts, text: string) => {
      const s = canonText(text, o.choice("canonicalize", ["none", "url-sorted-query"] as const, "none"));
      const e = o.choice("encoding", ENCODINGS as ["hex"], "hex");
      const expected = await hmac(hashOf(o), secretOf(o), s);
      const given = dec((o.str("signature", "") ?? "").trim(), e);
      const ok = given !== null && timingSafeEqual(given, expected);
      return {
        match: ok,
        result: ok ? "valid" : "invalid",
        algorithm: hashOf(o),
        encoding: e,
        signatureWellFormed: given !== null,
        hint: ok
          ? ""
          : given === null
            ? `The signature is not valid ${e}`
            : "Secret, algorithm, encoding or the signed text differ from the signer",
      };
    },
  }),
});

// ------------------------------------------------------------------------------------------------- expiry
function expiryRow(line: string, now: number) {
  let u: URL | null = null;
  try {
    u = new URL(line);
  } catch {
    u = null;
  }
  if (!u) return { input: line.slice(0, 80), found: false, detail: "not a URL" };
  const q = u.searchParams;
  const get = (...names: string[]) => names.map((n) => [n, q.get(n)] as const).find(([, v]) => v);
  let expires: number | null = null;
  let source = "";
  let issued: number | null = null;
  const amz = q.get("X-Amz-Date") ?? q.get("X-Goog-Date");
  const amzTtl = q.get("X-Amz-Expires") ?? q.get("X-Goog-Expires");
  if (amz && amzTtl && /^\d+$/.test(amzTtl)) {
    issued = parseAmzDate(amz);
    if (issued !== null) {
      expires = issued + Number(amzTtl) * 1000;
      source = q.has("X-Amz-Date") ? "X-Amz-Date + X-Amz-Expires" : "X-Goog-Date + X-Goog-Expires";
    }
  }
  if (expires === null) {
    const p = get("expires", "Expires", "exp", "e", "expiry", "expires_at", "se", "st");
    if (p && p[0] !== "st") {
      const v = p[1]!;
      const t = /^\d+$/.test(v) ? Number(v) * (v.length > 11 ? 1 : 1000) : Date.parse(v);
      if (!Number.isNaN(t)) {
        expires = t;
        source = p[0];
      }
    }
  }
  if (expires === null)
    return {
      input: line.slice(0, 80),
      found: false,
      detail: "No expiry parameter found (expires, exp, e, se, X-Amz-Date + X-Amz-Expires, X-Goog-Date + X-Goog-Expires)",
    };
  const left = expires - now;
  return {
    input: `${u.origin}${u.pathname}`,
    found: true,
    source,
    issuedAt: issued ? new Date(issued).toISOString() : null,
    expiresAt: new Date(expires).toISOString(),
    checkedAt: new Date(now).toISOString(),
    expired: left <= 0,
    remainingSeconds: Math.trunc(left / 1000),
    remaining: humanDuration(Math.abs(left)) + (left <= 0 ? " ago" : " left"),
  };
}

export function humanDuration(ms: number): string {
  let s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  return [d ? `${d}d` : "", h ? `${h}h` : "", m ? `${m}m` : "", `${s - m * 60}s`].filter(Boolean).join(" ");
}

Object.assign(securitySignTools, {
  "url-expiration-calculator": mk({
    kh: "កម្មវិធីគណនាការផុតកំណត់របស់ URL",
    ov: [
      "Reads the expiry from a signed or expiring URL (expires, exp, se, X-Amz-Date + X-Amz-Expires, X-Goog-Date + X-Goog-Expires), shows the date and the time left, or computes an expiry from a start time and a lifetime.",
      "អានការផុតកំណត់ពី URL ចុះហត្ថលេខា ឬផុតកំណត់ (expires exp se X-Amz-Date + X-Amz-Expires X-Goog-Date + X-Goog-Expires) បង្ហាញកាលបរិច្ឆេទ និងពេលនៅសល់ ឬគណនាការផុតកំណត់ពីពេលចាប់ផ្តើម និងអាយុ។",
    ],
    use: [
      "Use it to check whether a presigned or magic link is still valid and to plan link lifetimes.",
      "ប្រើដើម្បីពិនិត្យថា presigned ឬ magic link នៅមានសុពលភាពឬទេ និងរៀបចំអាយុតំណ។",
    ],
    lim: [
      "Reads the expiry parameter only; it cannot know whether the server enforces it, whether the signature is valid, or revokes the link earlier. Values of 11 digits or fewer are read as seconds, longer ones as milliseconds. The clock is this device's unless you set one.",
      "អានតែប៉ារ៉ាម៉ែត្រផុតកំណត់ប៉ុណ្ណោះ៖ វាមិនអាចដឹងថាម៉ាស៊ីនមេអនុវត្តវា ហត្ថលេខាត្រឹមត្រូវ ឬដកតំណមុនឬទេ។ តម្លៃ ១១ ខ្ទង់ ឬតិចជាងអានជាវិនាទី វែងជាងអានជាមិល្លីវិនាទី។ ម៉ោងជារបស់ឧបករណ៍នេះ លុះត្រាតែអ្នកកំណត់។",
    ],
    opts: [
      tx("now", "", ["Reference time (ISO 8601 or Unix seconds); empty means now.", "ពេលយោង (ISO 8601 ឬ Unix វិនាទី) ទទេមានន័យថាឥឡូវ។"]),
      tx("start", "", [
        "Calculator mode: start time. Used with lifetimeSeconds when the text box is empty.",
        "របៀបគណនា៖ ពេលចាប់ផ្តើម។ ប្រើជាមួយ lifetimeSeconds ពេលប្រអប់អត្ថបទទទេ។",
      ]),
      nu("lifetimeSeconds", 3600, 1, 31536000, ["Calculator mode: lifetime in seconds.", "របៀបគណនា៖ អាយុជាវិនាទី។"]),
    ],
    s: [
      { input: "https://cdn.example.com/f.zip?expires=1735693200&sig=abc", now: "2025-01-01T00:00:00Z" },
      {
        input: "https://b.s3.amazonaws.com/k?X-Amz-Date=20250101T000000Z&X-Amz-Expires=900\nhttps://x.test/?exp=1700000000",
        now: "2025-01-01T00:10:00Z",
      },
    ],
    rel: ["signed-url-generator", "signed-url-validator"],
    refs: ["aws-presigned", "rfc3986"],
    sensitive: true,
    run: (o: Opts, text: string) => {
      const now = parseTime(o.str("now", ""), Date.now());
      const start = o.str("start", "");
      if (!text.trim() && start) {
        const s = parseTime(start, now);
        const life = o.int("lifetimeSeconds", 3600, 1, 31536000);
        const expires = s + life * 1000;
        return {
          startsAt: new Date(s).toISOString(),
          lifetimeSeconds: life,
          expiresAt: new Date(expires).toISOString(),
          unixSeconds: Math.floor(expires / 1000),
          expired: now >= expires,
          remaining: humanDuration(Math.abs(expires - now)) + (now >= expires ? " ago" : " left"),
        };
      }
      return perLine(text, (l) => expiryRow(l, now), {}, false);
    },
  }),
});

// ------------------------------------------------------------------------------------------------- checklist
const ITEMS: Record<string, [string, string][]> = {
  always: [
    [
      "Allow only https (and http only where required); reject javascript:, data:, file: and other schemes.",
      "អនុញ្ញាតតែ https (និង http តែពេលចាំបាច់) ហើយបដិសេធ javascript: data: file: និង scheme ផ្សេង។",
    ],
    [
      "Parse with one trusted parser and validate the parsed host, not the raw string.",
      "ញែកដោយកម្មវិធីញែកដែលទុកចិត្តតែមួយ ហើយផ្ទៀងផ្ទាត់ host ដែលបានញែក មិនមែន string ដើម។",
    ],
    [
      "Never put passwords, tokens or personal data in URLs; they leak into logs, history and referrers.",
      "កុំដាក់ពាក្យសម្ងាត់ token ឬទិន្នន័យផ្ទាល់ខ្លួនក្នុង URL ព្រោះវាលេចធ្លាយក្នុងកំណត់ហេតុ ប្រវត្តិ និង referrer។",
    ],
    [
      "Reject or normalize hidden, bidirectional and look-alike Unicode characters in hosts.",
      "បដិសេធ ឬធ្វើឱ្យទៅជាស្តង់ដារតួអក្សរ Unicode លាក់ ត្រួតទិស និងស្រដៀងគ្នាក្នុង host។",
    ],
    ["Set a maximum URL length and cap the number of parameters.", "កំណត់ប្រវែង URL អតិបរមា និងកំណត់ចំនួនប៉ារ៉ាម៉ែត្រ។"],
  ],
  userInput: [
    [
      "Decode once, then validate; reject values that still contain encoded sequences after decoding.",
      "ឌិកូដម្តង បន្ទាប់មកផ្ទៀងផ្ទាត់ ហើយបដិសេធតម្លៃដែលនៅមានលំដាប់អ៊ិនកូដបន្ទាប់ពីឌិកូដ។",
    ],
    [
      "Escape output for its context (HTML, attribute, JavaScript, URL) and use parameterized queries.",
      "Escape លទ្ធផលតាមបរិបទ (HTML attribute JavaScript URL) ហើយប្រើ query ដែលមានប៉ារ៉ាម៉ែត្រ។",
    ],
    [
      "Reject path traversal (../, encoded variants) and resolve the canonical path before file access.",
      "បដិសេធ path traversal (../ ទម្រង់អ៊ិនកូដ) ហើយដោះស្រាយផ្លូវ canonical មុនចូលប្រើឯកសារ។",
    ],
  ],
  redirects: [
    ["Redirect only to relative paths or to an allow-list of exact hosts.", "Redirect តែទៅផ្លូវធៀប ឬបញ្ជីអនុញ្ញាតនៃ host ពិតប្រាកដ។"],
    [
      "Compare the parsed host, not a prefix or contains check (good.com.evil.test, good.com@evil.test).",
      "ប្រៀបធៀប host ដែលបានញែក មិនមែនពិនិត្យបុព្វបទ ឬ contains (good.com.evil.test good.com@evil.test)។",
    ],
    ["Reject //host, \\host and encoded forms in redirect parameters.", "បដិសេធ //host \\host និងទម្រង់អ៊ិនកូដក្នុងប៉ារ៉ាម៉ែត្រ redirect។"],
  ],
  fetching: [
    [
      "Resolve DNS yourself, then block loopback, private, link-local, metadata and reserved addresses on the resolved IP.",
      "ដោះស្រាយ DNS ដោយខ្លួនឯង បន្ទាប់មកហាមឃាត់អាសយដ្ឋាន loopback ឯកជន link-local metadata និងរក្សាទុកលើ IP ដែលបានដោះស្រាយ។",
    ],
    [
      "Connect to the validated IP, do not follow redirects blindly, and re-validate every hop.",
      "ភ្ជាប់ទៅ IP ដែលបានផ្ទៀងផ្ទាត់ កុំតាម redirect ងងឹត និងផ្ទៀងផ្ទាត់ឡើងវិញគ្រប់ hop។",
    ],
    ["Restrict ports and schemes, set timeouts and a response size limit.", "កំណត់ច្រក និង scheme កំណត់ timeout និងដែនកំណត់ទំហំចម្លើយ។"],
  ],
  signed: [
    [
      "Sign method, host, path and sorted query; include an expiry and keep lifetimes short.",
      "ចុះហត្ថលេខា method host path និង query តម្រៀប ដាក់ការផុតកំណត់ និងរក្សាអាយុខ្លី។",
    ],
    [
      "Compare signatures in constant time and verify the expiry on the server clock.",
      "ប្រៀបធៀបហត្ថលេខាក្នុងពេលថេរ ហើយផ្ទៀងផ្ទាត់ការផុតកំណត់តាមម៉ោងម៉ាស៊ីនមេ។",
    ],
    ["Keep secrets server-side, rotate them, and never log full signed URLs.", "រក្សាសម្ងាត់នៅម៉ាស៊ីនមេ បង្វិលវា ហើយកុំកត់ត្រា URL ចុះហត្ថលេខាពេញ។"],
  ],
  tracking: [
    [
      "Strip tracking parameters before sharing or caching, and avoid sensitive values in campaign tags.",
      "លុបប៉ារ៉ាម៉ែត្រតាមដានមុនចែករំលែក ឬ cache ហើយជៀសវាងតម្លៃងាយរងគ្រោះក្នុងស្លាកយុទ្ធនាការ។",
    ],
    [
      "Set Referrer-Policy so full URLs with parameters are not sent to other sites.",
      "កំណត់ Referrer-Policy ដើម្បីកុំផ្ញើ URL ពេញជាមួយប៉ារ៉ាម៉ែត្រទៅគេហទំព័រផ្សេង។",
    ],
  ],
};

Object.assign(securitySignTools, {
  "url-security-checklist-generator": mk({
    kh: "កម្មវិធីបង្កើតបញ្ជីត្រួតពិនិត្យសុវត្ថិភាព URL",
    input: false,
    ov: [
      "Builds a Markdown, plain text or JSON security checklist for URL handling, choosing the sections that apply to your feature (user input, redirects, server-side fetching, signed links, tracking).",
      "បង្កើតបញ្ជីត្រួតពិនិត្យសុវត្ថិភាព Markdown អត្ថបទធម្មតា ឬ JSON សម្រាប់ការគ្រប់គ្រង URL ដោយជ្រើសផ្នែកដែលអនុវត្តលើមុខងាររបស់អ្នក (ទិន្នន័យអ្នកប្រើ redirect ការទាញយកពីម៉ាស៊ីនមេ តំណចុះហត្ថលេខា ការតាមដាន)។",
    ],
    use: [
      "Use it for design reviews, pull request templates and release checks.",
      "ប្រើសម្រាប់ការត្រួតពិនិត្យការរចនា ទម្រង់ pull request និងការត្រួតពិនិត្យមុនចេញផ្សាយ។",
    ],
    lim: [
      "A starting checklist based on common guidance (OWASP); it is not an audit or a guarantee, and your threat model may need more items.",
      "បញ្ជីចាប់ផ្តើមផ្អែកលើការណែនាំទូទៅ (OWASP)៖ វាមិនមែនជាសវនកម្ម ឬការធានាទេ ហើយគំរូការគំរាមកំហែងរបស់អ្នកអាចត្រូវការធាតុបន្ថែម។",
    ],
    opts: [
      bo("userInput", true, ["Include items for user-supplied URLs and parameters.", "រួមធាតុសម្រាប់ URL និងប៉ារ៉ាម៉ែត្រដែលអ្នកប្រើផ្តល់។"]),
      bo("redirects", true, ["Include redirect items.", "រួមធាតុ redirect។"]),
      bo("fetching", true, ["Include server-side fetching (SSRF) items.", "រួមធាតុការទាញយកពីម៉ាស៊ីនមេ (SSRF)។"]),
      bo("signed", false, ["Include signed and expiring link items.", "រួមធាតុតំណចុះហត្ថលេខា និងផុតកំណត់។"]),
      bo("tracking", false, ["Include tracking parameter items.", "រួមធាតុប៉ារ៉ាម៉ែត្រតាមដាន។"]),
      se("format", ["markdown", "text", "json"], "markdown", ["Output format.", "ទម្រង់លទ្ធផល។"]),
      se("language", ["auto", "en", "kh"], "auto", ["Language of the checklist items.", "ភាសានៃធាតុក្នុងបញ្ជី។"]),
    ],
    s: [
      { format: "markdown" },
      { userInput: false, redirects: false, fetching: true, signed: true, tracking: true, format: "json", language: "kh" },
    ],
    rel: ["url-security-analyzer", "url-ssrf-risk-analyzer", "url-open-redirect-risk-analyzer"],
    refs: ["owasp-ssrf", "owasp-redirects", "rfc3986"],
    run: (o: Opts) => {
      const language = o.choice("language", ["auto", "en", "kh"] as const, "auto");
      const lang =
        language === "kh" || (language === "auto" && typeof document !== "undefined" && document.documentElement.lang === "km") ? 1 : 0;
      const sections = [
        "always",
        ...["userInput", "redirects", "fetching", "signed", "tracking"].filter((k) =>
          o.bool(k, k === "userInput" || k === "redirects" || k === "fetching"),
        ),
      ];
      const fmt = o.choice("format", ["markdown", "text", "json"] as const, "markdown");
      if (fmt === "json")
        return out(
          JSON.stringify(Object.fromEntries(sections.map((s) => [s, ITEMS[s].map((i) => i[lang])])), null, 2),
          "url-security-checklist.json",
          {},
          "application/json",
        );
      const headings: Record<string, string> = {
        always: "គ្រប់ករណី",
        userInput: "ទិន្នន័យពីអ្នកប្រើ",
        redirects: "ការបញ្ជូនបន្ត",
        fetching: "ការទាញយក",
        signed: "URL មានហត្ថលេខា",
        tracking: "ការតាមដាន",
      };
      const title = (s: string): string => (lang ? headings[s] : s.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()));
      const body = sections
        .map((s) =>
          fmt === "markdown"
            ? `## ${title(s)}\n\n${ITEMS[s].map((i) => `- [ ] ${i[lang]}`).join("\n")}`
            : `${title(s).toUpperCase()}\n${ITEMS[s].map((i) => `[ ] ${i[lang]}`).join("\n")}`,
        )
        .join("\n\n");
      return out(
        fmt === "markdown" ? `# ${lang ? "បញ្ជីត្រួតពិនិត្យសុវត្ថិភាព URL" : "URL security checklist"}\n\n${body}` : body,
        fmt === "markdown" ? "url-security-checklist.md" : "url-security-checklist.txt",
        { sections: sections.length },
        fmt === "markdown" ? "text/markdown" : "text/plain",
      );
    },
  }),
});
