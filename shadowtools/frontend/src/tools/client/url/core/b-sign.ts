/* HMAC and AWS Signature Version 4 signing with WebCrypto, locally. Secrets never leave the tab and are never written into an output URL. */
import { fail } from "./errors";

const enc = new TextEncoder();

export function webCrypto(): SubtleCrypto {
  const c = globalThis.crypto;
  if (!c?.subtle) fail("bNoWebCrypto");
  return c.subtle;
}

export const toHex = (b: ArrayBuffer | Uint8Array): string => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

export function toBase64Url(b: ArrayBuffer | Uint8Array): string {
  let s = "";
  for (const x of new Uint8Array(b)) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromHex(h: string): Uint8Array | null {
  if (!/^([0-9a-fA-F]{2})+$/.test(h)) return null;
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function fromBase64Url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*={0,2}$/.test(s)) return null;
  try {
    const bin = atob(
      s
        .replace(/-/g, "+")
        .replace(/_/g, "/")
        .replace(/=+$/, "")
        .padEnd(Math.ceil(s.replace(/=+$/, "").length / 4) * 4, "="),
    );
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

export type HmacHash = "SHA-256" | "SHA-384" | "SHA-512";

export async function hmac(hash: HmacHash, key: Uint8Array | string, message: string): Promise<Uint8Array> {
  const subtle = webCrypto();
  const raw = typeof key === "string" ? enc.encode(key) : key;
  const k = await subtle.importKey("raw", raw as BufferSource, { name: "HMAC", hash }, false, ["sign"]);
  return new Uint8Array(await subtle.sign("HMAC", k, enc.encode(message)));
}

export async function sha256Hex(message: string): Promise<string> {
  return toHex(await webCrypto().digest("SHA-256", enc.encode(message)));
}

/** Constant-time comparison of two byte strings (length differences still return early). */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i += 1) d |= a[i] ^ b[i];
  return d === 0;
}

/** RFC 3986 unreserved-only percent encoding (what SigV4 requires). */
export const awsEncode = (s: string, slash = true): string =>
  [...enc.encode(s)]
    .map((b) => {
      const c = String.fromCharCode(b);
      return /[A-Za-z0-9\-._~]/.test(c) || (!slash && c === "/") ? c : `%${b.toString(16).toUpperCase().padStart(2, "0")}`;
    })
    .join("");

export interface SigV4Input {
  method: string;
  host: string;
  /** Path starting with `/` (not yet encoded segments are encoded here). */
  path: string;
  region: string;
  service: string;
  accessKeyId: string;
  secretKey: string;
  /** `YYYYMMDDTHHMMSSZ`. */
  amzDate: string;
  expires: number;
  sessionToken?: string;
  extraQuery?: [string, string][];
  /** When true the path is already encoded once (S3 keeps it as is). */
  signedHeaders?: string;
}

/** AWS Signature Version 4 presigned URL (query-string authentication). Returns the query string and the pieces for inspection. */
export async function sigV4Presign(
  i: SigV4Input,
): Promise<{ query: string; signature: string; canonicalRequest: string; stringToSign: string }> {
  const date = i.amzDate.slice(0, 8);
  const scope = `${date}/${i.region}/${i.service}/aws4_request`;
  const signedHeaders = i.signedHeaders ?? "host";
  const q: [string, string][] = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${i.accessKeyId}/${scope}`],
    ["X-Amz-Date", i.amzDate],
    ["X-Amz-Expires", String(i.expires)],
    ["X-Amz-SignedHeaders", signedHeaders],
    ...(i.sessionToken ? ([["X-Amz-Security-Token", i.sessionToken]] as [string, string][]) : []),
    ...(i.extraQuery ?? []),
  ];
  const canonQuery = q
    .map(([k, v]) => [awsEncode(k), awsEncode(v)] as const)
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const canonicalPath = i.path
    .split("/")
    .map((seg) => awsEncode(seg))
    .join("/");
  const canonicalRequest = [i.method.toUpperCase(), canonicalPath, canonQuery, `host:${i.host}\n`, signedHeaders, "UNSIGNED-PAYLOAD"].join(
    "\n",
  );
  const stringToSign = ["AWS4-HMAC-SHA256", i.amzDate, scope, await sha256Hex(canonicalRequest)].join("\n");
  let k = await hmac("SHA-256", `AWS4${i.secretKey}`, date);
  k = await hmac("SHA-256", k, i.region);
  k = await hmac("SHA-256", k, i.service);
  k = await hmac("SHA-256", k, "aws4_request");
  const signature = toHex(await hmac("SHA-256", k, stringToSign));
  return { query: `${canonQuery}&X-Amz-Signature=${signature}`, signature, canonicalRequest, stringToSign };
}

/** Parses `YYYYMMDDTHHMMSSZ` to epoch milliseconds (null when malformed). */
export function parseAmzDate(s: string): number | null {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(s);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
}

export function formatAmzDate(ms: number): string {
  return new Date(ms)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}
