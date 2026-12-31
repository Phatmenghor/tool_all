/* HTTP header set helpers and the parser for pasted `curl -I`, `curl -v` and raw header text. Shared by every header based checker. */
export interface HeaderPair {
  name: string;
  value: string;
}

export class HeaderSet {
  readonly list: HeaderPair[];

  constructor(list: HeaderPair[]) {
    this.list = list;
  }

  /** First value of a header (case-insensitive) or null. */
  get(name: string): string | null {
    const n = name.toLowerCase();
    return this.list.find((h) => h.name.toLowerCase() === n)?.value ?? null;
  }

  /** Every value of a header (Set-Cookie repeats). */
  all(name: string): string[] {
    const n = name.toLowerCase();
    return this.list.filter((h) => h.name.toLowerCase() === n).map((h) => h.value);
  }

  has(name: string): boolean {
    return this.get(name) !== null;
  }

  names(): string[] {
    return this.list.map((h) => h.name);
  }
}

/** One response parsed from pasted text. */
export interface ParsedResponse {
  protocol: string | null;
  status: number | null;
  reason: string | null;
  headers: HeaderPair[];
  /** Request line seen with curl -v ("GET / HTTP/2"). */
  request: string | null;
}

export interface ParsedHttpText {
  responses: ParsedResponse[];
  /** Facts curl -v prints on `*` lines. */
  info: {
    tlsProtocol: string | null;
    cipher: string | null;
    alpn: string | null;
    remoteAddress: string | null;
    certSubject: string | null;
    certIssuer: string | null;
    certExpire: string | null;
  };
  /** Request headers seen with curl -v (lines starting with `>`). */
  requestHeaders: HeaderPair[];
}

const STATUS = /^HTTP\/(\d(?:\.\d)?)\s+(\d{3})(?:\s+(.*))?$/i;
const HEADER = /^([!#$%&'*+.^_`|~0-9A-Za-z-]+):[ \t]*(.*?)[ \t]*$/;

/** Parse curl -I / -i / -v output or a raw header block. Never invents data: lines it does not understand are skipped. */
export function parseHttpText(text: string): ParsedHttpText {
  const out: ParsedHttpText = {
    responses: [],
    info: { tlsProtocol: null, cipher: null, alpn: null, remoteAddress: null, certSubject: null, certIssuer: null, certExpire: null },
    requestHeaders: [],
  };
  let cur: ParsedResponse | null = null;
  let lastRequest: string | null = null;
  for (const rawLine of text.replace(/\r/g, "").split("\n")) {
    let line = rawLine;
    if (line.startsWith("* ")) {
      const l = line.slice(2);
      const tls = /SSL connection using (TLSv[\d.]+|SSLv\d)\s*\/\s*(\S+)/i.exec(l) ?? /(TLSv1\.\d)\s*\(IN\)/.exec(l);
      if (/SSL connection using/i.test(l) && tls) {
        out.info.tlsProtocol = tls[1] ?? null;
        out.info.cipher = tls[2] ?? null;
      }
      const alpn = /ALPN(?:,|:)?\s*(?:server )?(?:accepted|negotiated)?\s*(?:to use )?(h2|http\/1\.1|h3)/i.exec(l);
      if (alpn) out.info.alpn = alpn[1]!.toLowerCase();
      const ip = /Connected to \S+ \(([^)]+)\) port/i.exec(l);
      if (ip) out.info.remoteAddress = ip[1]!;
      const sub = /^\s*subject:\s*(.+)$/i.exec(l);
      if (sub) out.info.certSubject = sub[1]!;
      const iss = /^\s*issuer:\s*(.+)$/i.exec(l);
      if (iss) out.info.certIssuer = iss[1]!;
      const exp = /^\s*expire date:\s*(.+)$/i.exec(l);
      if (exp) out.info.certExpire = exp[1]!;
      continue;
    }
    if (line.startsWith("> ")) {
      line = line.slice(2);
      const req = /^([A-Z]+) \S+ HTTP\/[\d.]+$/.exec(line);
      if (req) lastRequest = line;
      else {
        const h = HEADER.exec(line);
        if (h) out.requestHeaders.push({ name: h[1]!, value: h[2]! });
      }
      continue;
    }
    if (line.startsWith("< ")) line = line.slice(2);
    else if (line.startsWith("{") || line.startsWith("}")) continue;
    if (!line.trim()) {
      cur = null;
      continue;
    }
    const s = STATUS.exec(line.trim());
    if (s) {
      cur = { protocol: `HTTP/${s[1]}`, status: Number(s[2]), reason: s[3]?.trim() || null, headers: [], request: lastRequest };
      out.responses.push(cur);
      continue;
    }
    const h = HEADER.exec(line);
    if (h) {
      if (!cur) {
        cur = { protocol: null, status: null, reason: null, headers: [], request: null };
        out.responses.push(cur);
      }
      cur.headers.push({ name: h[1]!, value: h[2]! });
    }
  }
  return out;
}

/** Split a header value on commas that are outside quotes. */
export function splitCommaList(v: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (const ch of v) {
    if (ch === '"') q = !q;
    if (ch === "," && !q) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
