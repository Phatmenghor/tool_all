/* SSH public key and known_hosts parsing, fingerprints and randomart (agent B). Private keys are never accepted. Verified against ssh-keygen -l. */
import { fail } from "./errors";
import { md5Bytes, sha256Bytes, toHex } from "./b-sha";

export interface PubKey {
  type: string;
  /** Short family name used by ssh-keygen: RSA, ED25519, ECDSA, DSA, ED25519-SK, ECDSA-SK. */
  family: string;
  bits: number;
  comment: string;
  options: string;
  blob: Uint8Array;
  sha256: string;
  md5: string;
  weak: string | null;
}

const FAMILY: Record<string, string> = {
  "ssh-rsa": "RSA",
  "ssh-ed25519": "ED25519",
  "ssh-dss": "DSA",
  "ecdsa-sha2-nistp256": "ECDSA",
  "ecdsa-sha2-nistp384": "ECDSA",
  "ecdsa-sha2-nistp521": "ECDSA",
  "sk-ssh-ed25519@openssh.com": "ED25519-SK",
  "sk-ecdsa-sha2-nistp256@openssh.com": "ECDSA-SK",
};
export const KEY_TYPES = Object.keys(FAMILY);

export function b64decode(s: string): Uint8Array {
  const clean = s.replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) fail("bParse", { what: "key", detail: "the key data is not valid base64" });
  const bin = typeof atob === "function" ? atob(clean) : Buffer.from(clean, "base64").toString("binary");
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export function b64encode(bytes: Uint8Array, pad = true): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 1) s += String.fromCharCode(bytes[i]);
  const r = typeof btoa === "function" ? btoa(s) : Buffer.from(s, "binary").toString("base64");
  return pad ? r : r.replace(/=+$/, "");
}

/** Reads the SSH wire format strings of a key blob. */
function strings(blob: Uint8Array, max = 8): Uint8Array[] {
  const res: Uint8Array[] = [];
  let i = 0;
  while (i + 4 <= blob.length && res.length < max) {
    const n = ((blob[i] << 24) | (blob[i + 1] << 16) | (blob[i + 2] << 8) | blob[i + 3]) >>> 0;
    i += 4;
    if (n > blob.length - i) fail("bParse", { what: "key", detail: "the key data is truncated or damaged" });
    res.push(blob.subarray(i, i + n));
    i += n;
  }
  return res;
}

const bitLength = (b: Uint8Array): number => {
  let i = 0;
  while (i < b.length && b[i] === 0) i += 1;
  if (i === b.length) return 0;
  return (b.length - i) * 8 - Math.clz32(b[i]) + 24;
};

export function rejectPrivate(text: string): void {
  if (/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----|PuTTY-User-Key-File|openssh-key-v1/.test(text)) fail("bPrivateKey");
}

/** Parses one authorized_keys / .pub line: [options] type base64 [comment]. */
export function parsePubKey(line: string): PubKey {
  rejectPrivate(line);
  const t = line.trim();
  const tm = new RegExp(`(?:^|\\s)(${KEY_TYPES.map((x) => x.replace(/[.+]/g, "\\$&")).join("|")})\\s+([A-Za-z0-9+/=]+)(?:\\s+(.*))?$`).exec(
    t,
  );
  if (!tm) fail("bParse", { what: "public key", detail: "expected: ssh-ed25519 AAAA... comment" });
  const m = tm!;
  const options = t.slice(0, m.index).trim();
  const blob = b64decode(m[2]);
  const parts = strings(blob);
  const typeInBlob = new TextDecoder().decode(parts[0] ?? new Uint8Array());
  if (typeInBlob !== m[1]) fail("bParse", { what: "public key", detail: `the key says ${m[1]} but its data is ${typeInBlob || "empty"}` });
  const family = FAMILY[m[1]];
  let bits = 0;
  let weak: string | null = null;
  if (m[1] === "ssh-rsa") {
    bits = bitLength(parts[2] ?? new Uint8Array());
    if (bits < 2048) weak = `RSA ${bits} bits is too small; use 3072+ bits or ed25519`;
    else if (bits < 3072) weak = "RSA below 3072 bits is considered weak today; prefer ed25519";
  } else if (m[1] === "ssh-ed25519" || m[1].startsWith("sk-ssh-ed25519")) bits = 256;
  else if (m[1] === "ssh-dss") {
    bits = bitLength(parts[1] ?? new Uint8Array());
    weak = "DSA keys are disabled in OpenSSH 7.0+ and should not be used";
  } else bits = Number(/nistp(\d+)/.exec(m[1])?.[1] ?? 0);
  const digest = sha256Bytes(blob);
  return {
    type: m[1],
    family,
    bits,
    comment: (m[3] ?? "").trim(),
    options,
    blob,
    sha256: `SHA256:${b64encode(digest, false)}`,
    md5: `MD5:${[...md5Bytes(blob)].map((b) => b.toString(16).padStart(2, "0")).join(":")}`,
    weak,
  };
}

/** OpenSSH "drunken bishop" randomart of the SHA-256 digest (identical to ssh-keygen -lv). */
export function randomart(key: PubKey): string {
  const digest = sha256Bytes(key.blob);
  const W = 17;
  const H = 9;
  const field = Array.from({ length: W }, () => new Array<number>(H).fill(0));
  let x = Math.floor(W / 2);
  let y = Math.floor(H / 2);
  for (const byte of digest) {
    let input = byte;
    for (let b = 0; b < 4; b += 1) {
      x += input & 1 ? 1 : -1;
      y += input & 2 ? 1 : -1;
      x = Math.max(0, Math.min(W - 1, x));
      y = Math.max(0, Math.min(H - 1, y));
      if (field[x][y] < 200) field[x][y] += 1;
      input >>= 2;
    }
  }
  const sx = Math.floor(W / 2);
  const sy = Math.floor(H / 2);
  const chars = " .o+=*BOX@%&#/^SE";
  const top = `[${key.family} ${key.bits}]`;
  const bar = (title: string) => {
    const padTotal = W - title.length;
    const left = Math.floor(padTotal / 2);
    return `+${"-".repeat(left)}${title}${"-".repeat(padTotal - left)}+`;
  };
  const rows: string[] = [bar(top)];
  for (let j = 0; j < H; j += 1) {
    let r = "|";
    for (let i = 0; i < W; i += 1) {
      if (i === x && j === y) r += "E";
      else if (i === sx && j === sy) r += "S";
      else r += chars[Math.min(field[i][j], chars.length - 3)];
    }
    rows.push(`${r}|`);
  }
  rows.push(bar("[SHA256]"));
  return rows.join("\n");
}

export interface KnownHost {
  line: number;
  marker: string;
  hosts: string[];
  hashed: boolean;
  key: PubKey;
}

/** Parses a known_hosts file. Unreadable lines are returned as problems. */
export function parseKnownHosts(text: string): { hosts: KnownHost[]; problems: { line: number; message: string }[] } {
  rejectPrivate(text);
  const hosts: KnownHost[] = [];
  const problems: { line: number; message: string }[] = [];
  text.split("\n").forEach((raw, i) => {
    const l = raw.replace(/\r$/, "").trim();
    if (!l || l.startsWith("#")) return;
    const m = /^(?:(@cert-authority|@revoked)\s+)?(\S+)\s+(.+)$/.exec(l);
    if (!m) {
      problems.push({ line: i + 1, message: "cannot read this line" });
      return;
    }
    try {
      hosts.push({ line: i + 1, marker: m[1] ?? "", hosts: m[2].split(","), hashed: m[2].startsWith("|1|"), key: parsePubKey(m[3]) });
    } catch (e) {
      problems.push({ line: i + 1, message: e instanceof Error ? e.message : "invalid key" });
    }
  });
  return { hosts, problems };
}

export { toHex };
