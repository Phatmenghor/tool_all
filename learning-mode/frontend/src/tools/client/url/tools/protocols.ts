/* URL Tools: special URL protocols (data, blob, file, ftp, sftp, websocket), repository and registry URLs, S3 URLs and presigning. Connection URL builders live in protocols-db.ts. */
import {
  checkHost,
  checkPort,
  credEnc,
  hostOpt,
  paramList,
  passOpt,
  portOpt,
  queryOf,
  result,
  revealOpt,
  userOpt,
  userinfo,
} from "../core/c-conn";
import { inputD, invalid, lines, opt, selD, tool } from "../core/c-kit";
import { formatAmzDate, parseAmzDate, sigV4Presign } from "../core/b-sign";
import type { UrlTool } from "../core/spec";
import { dbProtocolTools } from "./protocols-db";

const SECRET2 = "p@ss:w/rd#1";
const enc = new TextEncoder();
const b64 = (bytes: Uint8Array): string => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

const dataUri = tool({
  kh: "កម្មវិធីបង្កើត Data URI",
  ov: [
    "Builds an RFC 2397 data: URI from text, hex or Base64 content with a media type, a charset and either Base64 or percent-encoding.",
    "បង្កើត data: URI តាម RFC 2397 ពីអត្ថបទ hex ឬ Base64 ជាមួយ media type charset និង Base64 ឬ percent-encoding។",
  ],
  use: [
    "Use it to inline a small SVG, JSON or text snippet into HTML, CSS or a test fixture.",
    "ប្រើដើម្បីដាក់ SVG JSON ឬអត្ថបទតូចៗក្នុង HTML CSS ឬ fixture សាកល្បង។",
  ],
  limit: [
    "Everything is built in your browser. Base64 makes the content about 33 percent larger and browsers cap data URL length (for example Chrome about 2 MB), so this tool refuses content above 1,000,000 characters. A data: URI is not a good place for secrets: it is readable by anyone who sees the page.",
    "អ្វីៗត្រូវបានបង្កើតក្នុង browser។ Base64 ធ្វើឲ្យមាតិកាធំជាងប្រហែល ៣៣ ភាគរយ ហើយ browser កំណត់ប្រវែង data URL (ឧទាហរណ៍ Chrome ប្រហែល 2 MB) ដូច្នេះឧបករណ៍នេះបដិសេធមាតិកាលើស 1,000,000 តួអក្សរ។ data: URI មិនមែនជាកន្លែងល្អសម្រាប់សម្ងាត់ទេ ព្រោះអ្នកដែលឃើញទំព័រអាចអានបាន។",
  ],
  input: true,
  options: [
    inputD(["The content to encode.", "មាតិកាដែលត្រូវ encode។"]),
    opt("mediaType", "text", ["Media type, for example text/plain or image/svg+xml.", "Media type ឧទាហរណ៍ text/plain ឬ image/svg+xml។"], {
      default: "text/plain",
    }),
    opt("charset", "text", ["Charset parameter for text types; empty to omit.", "charset សម្រាប់ប្រភេទអត្ថបទ ទទេដើម្បីលុប។"], {
      default: "utf-8",
    }),
    selD("inputFormat", ["text", "hex", "base64"], "text", [
      "How the input is written: text (UTF-8), hex bytes or Base64 bytes.",
      "របៀបសរសេរ input៖ អត្ថបទ (UTF-8) បៃ hex ឬបៃ Base64។",
    ]),
    opt(
      "base64",
      "boolean",
      ["Encode the data as Base64 (otherwise percent-encode).", "Encode ទិន្នន័យជា Base64 (បើមិនដូច្នេះ percent-encode)។"],
      { default: true },
    ),
  ],
  samples: [
    { input: "Hello, Learning Mode!", mediaType: "text/plain", charset: "utf-8", base64: true },
    {
      input: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>',
      mediaType: "image/svg+xml",
      charset: "",
      base64: false,
    },
  ],
  related: ["data-uri-generator", "blob-url-reference", "url-encoder-decoder"],
  refs: ["rfc2397", "whatwg-url"],
  run: (o, text) => {
    if (text.length > 1_000_000) invalid("content above 1,000,000 characters");
    const mt = (o.str("mediaType", "text/plain") ?? "").trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/.test(mt)) invalid("media type");
    const cs = (o.str("charset", "") ?? "").trim();
    if (cs && !/^[A-Za-z0-9._:-]{1,40}$/.test(cs)) invalid("charset");
    const fmt = o.choice("inputFormat", ["text", "hex", "base64"], "text");
    let bytes: Uint8Array;
    if (fmt === "text") bytes = enc.encode(text);
    else if (fmt === "hex") {
      const h = text.replace(/\s|0x/gi, "");
      if (!/^(?:[0-9a-fA-F]{2})*$/.test(h)) invalid("hex input");
      bytes = Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
    } else {
      try {
        bytes = Uint8Array.from(atob(text.replace(/\s/g, "")), (c) => c.charCodeAt(0));
      } catch {
        return invalid("Base64 input");
      }
    }
    const useB64 = o.bool("base64", true);
    const body = useB64
      ? b64(bytes)
      : [...bytes]
          .map((b) =>
            /[A-Za-z0-9\-._~]/.test(String.fromCharCode(b)) ? String.fromCharCode(b) : `%${b.toString(16).toUpperCase().padStart(2, "0")}`,
          )
          .join("");
    const uri = `data:${mt}${cs ? `;charset=${cs}` : ""}${useB64 ? ";base64" : ""},${body}`;
    return {
      uri,
      bytes: bytes.length,
      uriLength: uri.length,
      ...(mt.startsWith("image/") ? { html: `<img src="${uri.replace(/"/g, "&quot;")}" alt="">` } : {}),
      warnings: uri.length > 32768 ? ["Longer than 32 KB: some older browsers and proxies reject such URLs."] : [],
    };
  },
});

const blobRef = tool({
  kh: "ឯកសារយោង Blob URL",
  ov: [
    "Explains blob: URLs (format, origin binding, lifetime, creation and revocation) and, if you give one, parses it into origin and identifier.",
    "ពន្យល់ពី blob: URL (ទម្រង់ ការភ្ជាប់នឹង origin អាយុកាល ការបង្កើត និងការដកហូត) ហើយប្រសិនបើអ្នកផ្តល់មួយ វិភាគវាជា origin និងអត្តសញ្ញាណ។",
  ],
  use: [
    "Use it to understand why a blob URL stops working in another tab, after reload or after revokeObjectURL.",
    "ប្រើដើម្បីយល់ថាហេតុអ្វី blob URL ឈប់ដំណើរការក្នុង tab ផ្សេង បន្ទាប់ពី reload ឬបន្ទាប់ពី revokeObjectURL។",
  ],
  limit: [
    "A blob URL only exists inside the browser that created it, so it cannot be fetched by a server, shared with another person or analysed for the file content. This page is a reference and a parser, it does not read any blob.",
    "blob URL មានតែក្នុង browser ដែលបង្កើតវាប៉ុណ្ណោះ ដូច្នេះម៉ាស៊ីនបម្រើមិនអាចទាញយក ចែករំលែកជាមួយអ្នកដទៃ ឬវិភាគមាតិកាឯកសារបានទេ។ ទំព័រនេះជាឯកសារយោង និងឧបករណ៍វិភាគ មិនអានអ្វីពី blob ទេ។",
  ],
  options: [
    opt(
      "url",
      "text",
      [
        "A blob URL to parse, for example blob:https://example.com/2c6f4a1e-5d2b-4f66-9e61-0d9a3c1f8b11 (optional).",
        "blob URL សម្រាប់វិភាគ ឧទាហរណ៍ blob:https://example.com/2c6f4a1e-5d2b-4f66-9e61-0d9a3c1f8b11 (ស្រេចចិត្ត)។",
      ],
      { default: "" },
    ),
  ],
  samples: [{ url: "blob:https://example.com/2c6f4a1e-5d2b-4f66-9e61-0d9a3c1f8b11" }, { url: "" }],
  related: ["data-uri-builder", "data-uri-generator", "url-scheme-reference"],
  refs: ["whatwg-url", "mdn-url"],
  run: (o) => {
    const u = (o.str("url", "") ?? "").trim();
    let parsed: Record<string, unknown> | undefined;
    if (u) {
      const m = /^blob:(.+)$/i.exec(u);
      if (!m) invalid("a blob URL starts with blob:");
      const inner = m![1];
      const i = inner.lastIndexOf("/");
      const origin = i < 0 ? "" : inner.slice(0, i);
      const id = i < 0 ? inner : inner.slice(i + 1);
      let originOk = false;
      try {
        const x = new URL(origin);
        originOk = (x.protocol === "http:" || x.protocol === "https:") && x.origin === origin;
      } catch {
        originOk = origin === "null";
      }
      parsed = {
        origin: origin || null,
        originIsSerializedOrigin: originOk,
        identifier: id,
        identifierIsUuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id),
        note: "Only the browser that created the URL can resolve it.",
      };
    }
    return {
      format: "blob:<origin>/<uuid>",
      created: "URL.createObjectURL(blobOrFile)",
      released: "URL.revokeObjectURL(url) or when the document that created it is unloaded",
      scope: "same origin only, only in the creating browser and only while the creating document lives",
      comparison: [
        { scheme: "blob:", content: "reference to bytes held by the browser", size: "any (memory)", shareable: "no" },
        { scheme: "data:", content: "the bytes are inside the URL", size: "limited by the browser", shareable: "yes, but long" },
        { scheme: "https:", content: "a server resource", size: "any", shareable: "yes" },
      ],
      example:
        'const url = URL.createObjectURL(new Blob(["hi"], { type: "text/plain" }));\nconsole.log(url); // blob:https://example.com/<uuid>\nURL.revokeObjectURL(url);',
      ...(parsed ? { parsed } : {}),
    };
  },
});

const winDrive = /^[A-Za-z]:[\\/]/;
const seg = (s: string) => credEnc(s);
const fileBuilder = tool({
  kh: "កម្មវិធីបង្កើត File URI",
  ov: [
    "Turns Windows, UNC and POSIX file paths into RFC 8089 file: URIs with correct drive letters, host and percent-encoding.",
    "បំប្លែងផ្លូវឯកសារ Windows UNC និង POSIX ទៅជា file: URI តាម RFC 8089 ជាមួយអក្សរ drive host និង percent-encoding ត្រឹមត្រូវ។",
  ],
  use: [
    "Use it for config files, test fixtures and links that point at a local or network file.",
    "ប្រើសម្រាប់ឯកសារ config fixture សាកល្បង និងតំណដែលចង្អុលទៅឯកសារក្នុងម៉ាស៊ីន ឬបណ្តាញ។",
  ],
  limit: [
    "A file: URI only means something on the machine that can see the path; browsers block links to it from web pages for security. Relative paths are refused because a file URI must be absolute.",
    "file: URI មានន័យតែលើម៉ាស៊ីនដែលមើលឃើញផ្លូវប៉ុណ្ណោះ ហើយ browser រារាំងតំណទៅវាពីទំព័របណ្តាញដើម្បីសុវត្ថិភាព។ ផ្លូវទាក់ទងត្រូវបានបដិសេធ ព្រោះ file URI ត្រូវតែ absolute។",
  ],
  input: true,
  options: [
    inputD([
      "File paths, one per line (C:\\Users\\me\\a.txt, \\\\server\\share\\a.txt or /home/me/a.txt).",
      "ផ្លូវឯកសារ មួយបន្ទាត់ក្នុងមួយ (C:\\Users\\me\\a.txt, \\\\server\\share\\a.txt ឬ /home/me/a.txt)។",
    ]),
    opt("host", "text", ["Optional host for a POSIX path (file://host/path).", "host ស្រេចចិត្តសម្រាប់ផ្លូវ POSIX (file://host/path)។"], {
      default: "",
    }),
  ],
  samples: [
    { input: "C:\\Users\\me\\My Documents\\a b.txt\n\\\\fileserver\\share\\report 2024.pdf\n/home/me/ខ្មែរ/note.txt" },
    { input: "/var/log/app.log", host: "nas.example.com" },
  ],
  related: ["file-uri-parser", "url-scheme-reference", "data-uri-builder"],
  refs: ["rfc8089", "rfc3986"],
  run: (o, text) => {
    const host = (o.str("host", "") ?? "").trim();
    const results = lines(text, 2000).map((p) => {
      if (p.startsWith("\\\\") || (p.startsWith("//") && /^\/\/[^/]/.test(p) && !p.startsWith("///"))) {
        const parts = p.replace(/\\/g, "/").replace(/^\/\//, "").split("/");
        const [h, ...rest] = parts;
        return { path: p, uri: `file://${checkHost(h)}/${rest.map(seg).join("/")}`, kind: "unc" };
      }
      if (winDrive.test(p)) {
        const [drive, ...rest] = p.replace(/\\/g, "/").split("/");
        return { path: p, uri: `file:///${drive.toUpperCase().slice(0, 1)}:/${rest.map(seg).join("/")}`, kind: "windows" };
      }
      if (p.startsWith("/"))
        return { path: p, uri: `file://${host ? checkHost(host) : ""}${p.split("/").map(seg).join("/")}`, kind: "posix" };
      return { path: p, uri: null, error: "relative path: a file URI must be absolute" };
    });
    return { count: results.length, results };
  },
});

const fileParser = tool({
  kh: "កម្មវិធីវិភាគ File URI",
  ov: [
    "Parses file: URIs (file:///, file://host/, file:/, the old file:///C| form) back to POSIX and Windows paths and reports hosts, queries and risky escapes.",
    "វិភាគ file: URI (file:/// file://host/ file:/ និងទម្រង់ចាស់ file:///C|) ត្រឡប់ទៅជាផ្លូវ POSIX និង Windows ហើយរាយការណ៍ host query និង escape ដែលមានហានិភ័យ។",
  ],
  use: [
    "Use it to see which file a URI really points at before opening or trusting it.",
    "ប្រើដើម្បីមើលថា URI ចង្អុលទៅឯកសារអ្វីពិតប្រាកដ មុនបើក ឬជឿជាក់។",
  ],
  limit: [
    "Only the text is analysed; the file is never opened or checked for existence. Percent-decoded slashes (%2F) and ../ are flagged because they are a classic path traversal trick.",
    "វិភាគតែអត្ថបទប៉ុណ្ណោះ ឯកសារមិនត្រូវបានបើក ឬពិនិត្យថាមានទេ។ slash ដែលបកកូដ (%2F) និង ../ ត្រូវបានចង្អុលបង្ហាញ ព្រោះជាល្បិច path traversal ធម្មតា។",
  ],
  input: true,
  options: [inputD(["file: URIs, one per line.", "file: URI មួយបន្ទាត់ក្នុងមួយ។"])],
  samples: [
    { input: "file:///C:/Users/me/My%20Documents/a.txt\nfile://fileserver/share/report.pdf\nfile:///home/me/a%20b.txt" },
    { input: "file:///etc/%2e%2e/passwd\nfile:///C|/Windows/notepad.exe\nhttp://example.com" },
  ],
  related: ["file-uri-builder", "url-encoder-decoder", "url-security-reference"],
  refs: ["rfc8089", "rfc3986"],
  run: (_o, text) => {
    const results = lines(text, 2000).map((l) => {
      const m = /^file:(?:\/\/([^/?#]*))?([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(l);
      if (!m) return { input: l, valid: false, error: "not a file: URI" };
      const host = m[1] ?? "";
      let raw = m[2] || "/";
      const warnings: string[] = [];
      let decoded: string;
      try {
        decoded = decodeURIComponent(raw);
      } catch {
        return { input: l, valid: false, error: "invalid percent-encoding" };
      }
      if (/%2f|%5c/i.test(raw)) warnings.push("encoded slash or back slash");
      if (/(^|[\\/])\.\.($|[\\/])/.test(decoded)) warnings.push("contains .. path segments");
      if (m[3] || m[4]) warnings.push("query or fragment is ignored by file systems");
      if (/[\u0000-\u001f]/.test(decoded)) warnings.push("control character");
      raw = decoded.replace(/^\/([A-Za-z])\|/, "/$1:");
      const drive = /^\/([A-Za-z]):(\/|$)/.exec(raw);
      const local = !host || host.toLowerCase() === "localhost";
      return {
        input: l,
        valid: true,
        host: host || null,
        posixPath: local && !drive ? raw : null,
        windowsPath: drive
          ? `${drive[1].toUpperCase()}:${raw.slice(3).replace(/\//g, "\\") || "\\"}`
          : !local
            ? `\\\\${host}${raw.replace(/\//g, "\\")}`
            : null,
        warnings,
      };
    });
    return { count: results.length, results };
  },
});

const ftpLike = (kind: "ftp" | "sftp") =>
  tool({
    kh: kind === "ftp" ? "កម្មវិធីបង្កើត FTP URL" : "កម្មវិធីបង្កើត SFTP URL",
    ov: [
      kind === "ftp"
        ? "Builds an ftp:// (or ftps://) URL with encoded credentials, port, path and the ;type= transfer mode of RFC 1738."
        : "Builds an sftp:// URL with user, port and an encoded path and the matching curl and sftp commands.",
      kind === "ftp"
        ? "បង្កើត URL ftp:// (ឬ ftps://) ជាមួយព័ត៌មានចូលប្រើដែល encode port path និងរបៀបផ្ទេរ ;type= របស់ RFC 1738។"
        : "បង្កើត URL sftp:// ជាមួយ user port និង path ដែល encode និងពាក្យបញ្ជា curl និង sftp ដែលត្រូវគ្នា។",
    ],
    use: [
      kind === "ftp"
        ? "Use it for legacy transfers, curl commands and backup tool configuration."
        : "Use it for curl, FileZilla and backup tools that take an sftp:// URL.",
      kind === "ftp"
        ? "ប្រើសម្រាប់ការផ្ទេរចាស់ ពាក្យបញ្ជា curl និងការកំណត់ឧបករណ៍ backup។"
        : "ប្រើសម្រាប់ curl FileZilla និងឧបករណ៍ backup ដែលទទួល URL sftp://។",
    ],
    limit: [
      kind === "ftp"
        ? "FTP sends the password in clear text unless the session is protected; ftps:// is an implicit-TLS convention, not an IANA scheme. A leading slash in the path is relative to the login directory unless you choose an absolute path (%2F)."
        : "sftp:// has no final standard (only an expired draft); clients differ in how they treat a leading slash. Prefer keys over a password in the URL.",
      kind === "ftp"
        ? "FTP ផ្ញើពាក្យសម្ងាត់ជាអក្សរច្បាស់ លុះត្រាតែសម័យត្រូវបានការពារ ហើយ ftps:// ជាទម្លាប់ implicit-TLS មិនមែនគ្រោង IANA ទេ។ / នៅដើម path ទាក់ទងនឹង directory ចូល លុះត្រាតែអ្នកជ្រើស path ពេញ (%2F)។"
        : "sftp:// មិនមានស្តង់ដារចុងក្រោយទេ (មានតែ draft ផុតកំណត់) ហើយ client ខុសគ្នាក្នុងការចាត់ទុក / នៅដើម។ ចូលចិត្ត key ជាងពាក្យសម្ងាត់ក្នុង URL។",
    ],
    sensitive: true,
    options: [
      hostOpt("files.example.com"),
      portOpt(kind === "ftp" ? 21 : 22),
      userOpt(kind === "ftp" ? "anonymous" : "deploy"),
      passOpt,
      opt("path", "text", ["Path on the server.", "path នៅលើម៉ាស៊ីនបម្រើ។"], { default: "pub/files/data.csv" }),
      opt(
        "absolute",
        "boolean",
        [
          "Treat the path as absolute from the file system root (written as %2F for FTP).",
          "ចាត់ទុក path ជា absolute ពី root នៃប្រព័ន្ធឯកសារ (សរសេរ %2F សម្រាប់ FTP)។",
        ],
        { default: false },
      ),
      ...(kind === "ftp"
        ? [
            selD("scheme", ["ftp", "ftps"], "ftp", ["ftp or ftps (implicit TLS convention).", "ftp ឬ ftps (ទម្លាប់ implicit TLS)។"]),
            selD("type", ["", "a", "i", "d"], "", [
              "Transfer type: a ASCII, i binary, d directory listing.",
              "ប្រភេទផ្ទេរ៖ a ASCII, i binary, d បញ្ជី directory។",
            ]),
          ]
        : []),
      revealOpt,
    ],
    samples: [
      kind === "ftp"
        ? {
            host: "files.example.com",
            port: 21,
            username: "anonymous",
            password: "guest@",
            path: "pub/files/data.csv",
            type: "i",
            scheme: "ftp",
          }
        : { host: "files.example.com", port: 22, username: "deploy", password: "", path: "/var/data/report 1.csv", absolute: true },
      kind === "ftp"
        ? {
            host: "ftp.example.com",
            port: 2121,
            username: "bob",
            password: SECRET2,
            path: "/etc/motd",
            absolute: true,
            scheme: "ftps",
            reveal: true,
          }
        : { host: "files.example.com", port: 2222, username: "deploy", password: "pw", path: "inbox", reveal: true },
    ],
    related:
      kind === "ftp"
        ? ["sftp-url-builder", "ssh-connection-uri-builder", "url-scheme-reference"]
        : ["ftp-url-builder", "ssh-connection-uri-builder", "git-ssh-to-https-url-converter"],
    refs: ["rfc1738", "rfc3986"],
    run: (o) => {
      const host = checkHost(o.str("host", "", true) as string);
      const dp = kind === "ftp" ? 21 : 22;
      const port = checkPort(o.int("port", dp, 1, 65535));
      const user = o.str("username", "") ?? "";
      const pass = o.str("password", "") ?? "";
      const raw = (o.str("path", "") ?? "").replace(/^\/+/, "");
      const abs = o.bool("absolute");
      const scheme = kind === "ftp" ? o.choice("scheme", ["ftp", "ftps"], "ftp") : "sftp";
      const type = kind === "ftp" ? o.choice("type", ["", "a", "i", "d"], "") : "";
      const ui = userinfo(user, pass);
      const p = raw.split("/").map(seg).join("/");
      const pathPart = kind === "ftp" ? `/${abs ? `%2F${p}` : p}` : `/${abs ? "/" : ""}${p}`;
      const tail = `${host}${port === dp ? "" : `:${port}`}${pathPart}${type ? `;type=${type}` : ""}`;
      return result(
        o,
        `${scheme}://${ui.full}${tail}`,
        `${scheme}://${ui.masked}${tail}`,
        {
          command:
            kind === "ftp"
              ? `curl ${user ? `--user ${user}` : ""} "${scheme}://${host}${port === dp ? "" : `:${port}`}${pathPart}"`.replace("  ", " ")
              : `sftp ${port === dp ? "" : `-P ${port} `}${user ? `${user}@` : ""}${host}`,
        },
        !!pass,
        kind === "ftp" && scheme === "ftp" ? ["Plain FTP is not encrypted."] : [],
      );
    },
  });

const websocket = tool({
  kh: "កម្មវិធីបង្កើត WebSocket URL",
  ov: [
    "Builds a ws:// or wss:// URL with host, port, path and query, omits default ports and refuses fragments as RFC 6455 requires.",
    "បង្កើត URL ws:// ឬ wss:// ជាមួយ host port path និង query លុប port លំនាំដើម ហើយបដិសេធ fragment តាមដែល RFC 6455 តម្រូវ។",
  ],
  use: [
    "Use it for browser clients, load tests and reverse proxy configuration of WebSocket endpoints.",
    "ប្រើសម្រាប់ client browser តេស្តផ្ទុក និងការកំណត់ reverse proxy នៃ endpoint WebSocket។",
  ],
  limit: [
    "Only the URL is built; the tool does not open a connection. A page served over https must use wss:// because browsers block mixed content. Tokens in the query string end up in server logs: prefer a first message or a short-lived ticket.",
    "បង្កើតតែ URL ប៉ុណ្ណោះ ឧបករណ៍មិនបើកការតភ្ជាប់ទេ។ ទំព័រដែលផ្តល់តាម https ត្រូវប្រើ wss:// ព្រោះ browser រារាំង mixed content។ token ក្នុង query string ទៅចុងក្នុង log ម៉ាស៊ីនបម្រើ៖ ចូលចិត្តសារដំបូង ឬ ticket អាយុខ្លី។",
  ],
  options: [
    selD("scheme", ["wss", "ws"], "wss", ["wss (TLS, port 443) or ws (port 80).", "wss (TLS, port 443) ឬ ws (port 80)។"]),
    hostOpt("chat.example.com"),
    portOpt(),
    opt("path", "text", ["Path, for example /socket.", "path ឧទាហរណ៍ /socket។"], { default: "/socket" }),
    opt("params", "textarea", ["Query parameters, one name=value per line.", "query parameter មួយ name=value ក្នុងមួយបន្ទាត់។"], {
      default: "room=general",
    }),
  ],
  samples: [
    { scheme: "wss", host: "chat.example.com", path: "/socket", params: "room=general" },
    { scheme: "ws", host: "localhost", port: 8080, path: "/ws", params: "" },
  ],
  related: ["mqtt-connection-url-builder", "amqp-connection-url-builder", "url-scheme-reference"],
  refs: ["rfc6455", "whatwg-url"],
  run: (o) => {
    const scheme = o.choice("scheme", ["wss", "ws"], "wss");
    const host = checkHost(o.str("host", "", true) as string);
    const def = scheme === "wss" ? 443 : 80;
    const port = checkPort(o.int("port", def, 1, 65535));
    const path = o.str("path", "/") ?? "/";
    if (/[?#\s]/.test(path))
      invalid("path must not contain ?, # or spaces (use the parameters; a fragment is not allowed in a WebSocket URL)");
    const qs = queryOf(paramList(o.str("params", "") ?? ""));
    const url = `${scheme}://${host}${port === def ? "" : `:${port}`}${path.startsWith("/") ? path : `/${path}`}${qs ? `?${qs}` : ""}`;
    return {
      url,
      javascript: `const socket = new WebSocket(${JSON.stringify(url)});`,
      warnings: [
        ...(scheme === "ws" && host !== "localhost" ? ["ws:// is not encrypted and is blocked from https pages."] : []),
        ...(/token|key|secret|auth/i.test(qs) ? ["A token in the query string will be logged by servers and proxies."] : []),
      ],
    };
  },
});

interface Remote {
  host: string;
  port: string;
  path: string;
  user: string;
  hadCredentials: boolean;
  from: string;
}
function parseRemote(l: string): Remote {
  let m =
    /^(?:(?<scheme>ssh|git\+ssh|https?|git):\/\/)(?:(?<auth>[^@/]*)@)?(?<host>\[[^\]]+\]|[^/:]+)(?::(?<port>\d+))?\/(?<path>.+)$/i.exec(l);
  if (m?.groups) {
    const g = m.groups;
    return {
      host: g.host.toLowerCase(),
      port: g.port ?? "",
      path: g.path.replace(/\/+$/, ""),
      user: g.auth && !g.scheme.startsWith("http") ? g.auth : "",
      hadCredentials: !!g.auth && g.scheme.startsWith("http") && g.auth.includes(":"),
      from: g.scheme.toLowerCase(),
    };
  }
  m = /^(?:(?<user>[^@/\s]+)@)?(?<host>[A-Za-z0-9.-]+):(?!\/\/)(?<path>[^\s]+)$/.exec(l);
  if (m?.groups && !/^[A-Za-z]:[\\/]/.test(l))
    return {
      host: m.groups.host.toLowerCase(),
      port: "",
      path: m.groups.path.replace(/^\/+/, "").replace(/\/+$/, ""),
      user: m.groups.user ?? "",
      hadCredentials: false,
      from: "scp",
    };
  return invalid(`not a Git remote URL: ${l.slice(0, 60)}`);
}
function remoteForms(r: Remote, o: { dotGit: boolean; user: string }) {
  const path = r.path.replace(/\.git$/, "");
  let httpsPath = path;
  let sshPath = path;
  let host = r.host;
  const notes: string[] = [];
  if (host === "dev.azure.com" || host === "ssh.dev.azure.com") {
    const parts = path
      .replace(/^v3\//, "")
      .replace(/\/_git\//, "/")
      .split("/");
    if (parts.length >= 3) {
      const [org, proj, repo] = parts;
      httpsPath = `${org}/${proj}/_git/${repo}`;
      sshPath = `v3/${org}/${proj}/${repo}`;
      return {
        https: `https://dev.azure.com/${httpsPath}`,
        sshScp: `${o.user}@ssh.dev.azure.com:${sshPath}`,
        sshUrl: `ssh://${o.user}@ssh.dev.azure.com/${sshPath}`,
        gitProtocol: null,
        notes: ["Azure DevOps uses its own path layout (_git for HTTPS, v3 for SSH) and no .git suffix."],
      };
    }
  }
  const suffix = o.dotGit ? ".git" : "";
  if (r.port) notes.push(`The port ${r.port} belongs to the ${r.from} service and is not carried over to the other protocol.`);
  host = host.replace(/^\[|\]$/g, "");
  return {
    https: `https://${r.host}/${httpsPath}${suffix}`,
    sshScp: `${o.user}@${host}:${sshPath}${suffix}`,
    sshUrl: `ssh://${o.user}@${r.host}${r.from === "ssh" || r.from === "git+ssh" ? (r.port ? `:${r.port}` : "") : ""}/${sshPath}${suffix}`,
    gitProtocol: `git://${r.host}/${path}${suffix}`,
    notes,
  };
}
const gitOpts = [
  opt("dotGit", "boolean", ["Keep or add the .git suffix.", "រក្សា ឬបន្ថែមបច្ច័យ .git។"], { default: true }),
  opt(
    "sshUser",
    "text",
    ["User for SSH forms (git for GitHub, GitLab, Bitbucket).", "user សម្រាប់ទម្រង់ SSH (git សម្រាប់ GitHub GitLab Bitbucket)។"],
    { default: "git" },
  ),
];
const gitTool = (kind: "any" | "ssh2https" | "https2ssh") =>
  tool({
    kh:
      kind === "any"
        ? "កម្មវិធីបំប្លែង Git Repository URL"
        : kind === "ssh2https"
          ? "កម្មវិធីបំប្លែង Git SSH ទៅ HTTPS URL"
          : "កម្មវិធីបំប្លែង Git HTTPS ទៅ SSH URL",
    ov: [
      kind === "any"
        ? "Parses any Git remote (HTTPS, ssh://, scp-style git@host:path, git://) and writes it in every other form, including the Azure DevOps layout."
        : kind === "ssh2https"
          ? "Converts SSH Git remotes (git@host:owner/repo.git or ssh://) to their HTTPS clone URL."
          : "Converts HTTPS Git remotes to the SSH clone URL in scp-style and ssh:// form.",
      kind === "any"
        ? "វិភាគ Git remote ណាមួយ (HTTPS ssh:// បែប scp git@host:path git://) ហើយសរសេរវាជាគ្រប់ទម្រង់ផ្សេងទៀត រួមទាំងទម្រង់ Azure DevOps។"
        : kind === "ssh2https"
          ? "បំប្លែង Git remote បែប SSH (git@host:owner/repo.git ឬ ssh://) ទៅជា URL clone HTTPS។"
          : "បំប្លែង Git remote បែប HTTPS ទៅជា URL clone SSH ក្នុងទម្រង់ scp និង ssh://។",
    ],
    use: [
      "Use it when a CI system, a submodule or a teammate needs the other protocol of the same repository.",
      "ប្រើពេលប្រព័ន្ធ CI submodule ឬមិត្តរួមការងារត្រូវការពិធីការផ្សេងនៃ repository តែមួយ។",
    ],
    limit: [
      "The conversion is textual and follows the common layout host/owner/repo. Self-hosted servers can map SSH and HTTPS paths differently, and an SSH port is not an HTTPS port. A password found in an HTTPS URL is dropped from the output and reported.",
      "ការបំប្លែងជាអត្ថបទ ហើយតាមរចនាសម្ព័ន្ធទូទៅ host/owner/repo។ ម៉ាស៊ីនបម្រើផ្ទាល់ខ្លួនអាចផ្គូផ្គង path SSH និង HTTPS ខុសគ្នា ហើយ port SSH មិនមែនជា port HTTPS ទេ។ ពាក្យសម្ងាត់ក្នុង URL HTTPS ត្រូវបានលុបពីលទ្ធផល ហើយរាយការណ៍។",
    ],
    input: true,
    sensitive: true,
    options: [inputD(["Git remote URLs, one per line.", "Git remote URL មួយបន្ទាត់ក្នុងមួយ។"]), ...gitOpts],
    samples: [
      {
        input:
          kind === "https2ssh"
            ? "https://github.com/octocat/Hello-World.git\nhttps://dev.azure.com/acme/web/_git/site"
            : "git@github.com:octocat/Hello-World.git\nssh://git@gitlab.example.com:2222/team/app.git",
      },
      {
        input:
          kind === "https2ssh"
            ? "https://user:secret@bitbucket.org/team/repo"
            : "https://github.com/octocat/Hello-World\ngit@ssh.dev.azure.com:v3/acme/web/site",
        dotGit: false,
        sshUser: "git",
      },
    ],
    related: [
      "git-repository-url-converter",
      "git-ssh-to-https-url-converter",
      "git-https-to-ssh-url-converter",
      "ssh-connection-uri-builder",
    ].filter(
      (s) =>
        s !==
        (kind === "any"
          ? "git-repository-url-converter"
          : kind === "ssh2https"
            ? "git-ssh-to-https-url-converter"
            : "git-https-to-ssh-url-converter"),
    ),
    refs: ["rfc3986"],
    run: (o, text) => {
      const opts = { dotGit: o.bool("dotGit", true), user: (o.str("sshUser", "git") ?? "git").replace(/[^A-Za-z0-9._-]/g, "") || "git" };
      const results = lines(text, 500).map((l) => {
        const r = parseRemote(l);
        const f = remoteForms(r, opts);
        const warn = [
          ...f.notes,
          ...(r.hadCredentials
            ? ["A password was found in the URL and was removed from the output: never commit credentials in a remote."]
            : []),
        ];
        if (kind === "ssh2https" && !["ssh", "git+ssh", "scp"].includes(r.from)) warn.push("The input is not an SSH remote.");
        if (kind === "https2ssh" && !/^https?$/.test(r.from)) warn.push("The input is not an HTTPS remote.");
        const base = { input: r.hadCredentials ? l.replace(/\/\/[^@/]*@/, "//***@") : l, host: r.host, path: r.path.replace(/\.git$/, "") };
        if (kind === "ssh2https") return { ...base, https: f.https, warnings: warn };
        if (kind === "https2ssh") return { ...base, sshScp: f.sshScp, sshUrl: f.sshUrl, warnings: warn };
        return { ...base, https: f.https, sshScp: f.sshScp, sshUrl: f.sshUrl, gitProtocol: f.gitProtocol, warnings: warn };
      });
      return { count: results.length, results };
    },
  });

const DOMAIN =
  /^(?:[a-zA-Z0-9]|[a-zA-Z0-9][a-zA-Z0-9-]*[a-zA-Z0-9])(?:\.(?:[a-zA-Z0-9]|[a-zA-Z0-9][a-zA-Z0-9-]*[a-zA-Z0-9]))*(?::[0-9]+)?$/;
const PATHC = /^[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*$/;
const dockerRef = tool({
  kh: "កម្មវិធីវិភាគ Docker Registry URL",
  ov: [
    "Parses a container image reference or a registry API URL into registry, repository, tag and digest, shows the normalized name and the manifest URL, and warns about :latest and tag-plus-digest.",
    "វិភាគ image reference របស់ container ឬ URL API របស់ registry ទៅជា registry repository tag និង digest បង្ហាញឈ្មោះស្តង់ដារ និង URL manifest ហើយព្រមានអំពី :latest និង tag រួមជាមួយ digest។",
  ],
  use: [
    "Use it to see where an image really comes from (an unqualified name means Docker Hub, library/ is added).",
    "ប្រើដើម្បីមើលថា image មកពីណាពិតប្រាកដ (ឈ្មោះគ្មានលក្ខណៈនិយមន័យមានន័យថា Docker Hub ហើយបន្ថែម library/)។",
  ],
  limit: [
    "Follows the distribution reference grammar (lower-case repository path, tag up to 128 characters, digest with hex of at least 32 digits). It does not contact a registry, so it cannot tell whether the image exists or what the digest of a tag is.",
    "តាមវេយ្យាករណ៍ reference របស់ distribution (path repository អក្សរតូច tag រហូត ១២៨ តួ digest ជាមួយ hex យ៉ាងតិច ៣២ ខ្ទង់)។ វាមិនទាក់ទង registry ទេ ដូច្នេះមិនអាចប្រាប់ថា image មានឬអត់ ឬ digest របស់ tag ជាអ្វី។",
  ],
  input: true,
  options: [inputD(["Image references or registry URLs, one per line.", "image reference ឬ URL registry មួយបន្ទាត់ក្នុងមួយ។"])],
  samples: [
    { input: "nginx\nghcr.io/owner/app:1.2.3\nlocalhost:5000/team/img@sha256:" + "a".repeat(64) },
    { input: "https://registry-1.docker.io/v2/library/nginx/manifests/latest\nQuay.io/Bad\nredis:7-alpine" },
  ],
  related: ["maven-repository-url-builder", "url-scheme-reference"],
  refs: ["rfc3986"],
  run: (_o, text) => {
    const results = lines(text, 500).map((l) => {
      let ref = l;
      const api = /^https?:\/\/([^/]+)\/v2\/(.+?)\/(manifests|blobs)\/(.+)$/.exec(l);
      if (api) ref = `${api[1]}/${api[2]}${api[4].includes(":") && api[3] === "blobs" ? "@" : ":"}${api[4]}`;
      let digest = "";
      const at = ref.indexOf("@");
      if (at >= 0) {
        digest = ref.slice(at + 1);
        ref = ref.slice(0, at);
        if (!/^[A-Za-z][A-Za-z0-9]*(?:[-_+.][A-Za-z][A-Za-z0-9]*)*:[0-9a-fA-F]{32,}$/.test(digest))
          return { input: l, valid: false, error: "invalid digest" };
      }
      let tag = "";
      const lastSlash = ref.lastIndexOf("/");
      const colon = ref.lastIndexOf(":");
      if (colon > lastSlash) {
        tag = ref.slice(colon + 1);
        ref = ref.slice(0, colon);
        if (!/^\w[\w.-]{0,127}$/.test(tag)) return { input: l, valid: false, error: "invalid tag" };
      }
      let domain = "";
      let rest = ref;
      const i = ref.indexOf("/");
      if (i > 0 && (/[.:]/.test(ref.slice(0, i)) || ref.slice(0, i) === "localhost")) {
        domain = ref.slice(0, i);
        rest = ref.slice(i + 1);
        if (!DOMAIN.test(domain)) return { input: l, valid: false, error: "invalid registry host" };
      }
      if (!rest || rest.length > 255 || !rest.split("/").every((c) => PATHC.test(c)))
        return { input: l, valid: false, error: "repository must be lower-case path components of [a-z0-9] separated by . _ __ or -" };
      const hub = !domain || domain === "docker.io" || domain === "index.docker.io";
      const registry = hub ? "docker.io" : domain;
      const repo = hub && !rest.includes("/") ? `library/${rest}` : rest;
      const apiHost = hub ? "registry-1.docker.io" : domain;
      const eff = tag || (digest ? "" : "latest");
      const warnings = [
        ...(!tag && !digest ? ["No tag: :latest is assumed. Pin a version or a digest for reproducible deployments."] : []),
        ...(tag === "latest" ? [":latest is a moving tag."] : []),
        ...(tag && digest ? ["Tag and digest together: the tag is ignored when pulling, only the digest counts."] : []),
      ];
      return {
        input: l,
        valid: true,
        registry,
        repository: repo,
        tag: eff || null,
        digest: digest || null,
        normalized: `${registry}/${repo}${eff ? `:${eff}` : ""}${digest ? `@${digest}` : ""}`,
        manifestUrl: `https://${apiHost}/v2/${repo}/manifests/${digest || eff}`,
        warnings,
      };
    });
    return { count: results.length, results };
  },
});

const maven = tool({
  kh: "កម្មវិធីបង្កើត Maven Repository URL",
  ov: [
    "Builds the repository URLs of a Maven artifact (jar, pom, sources, javadoc, checksums and maven-metadata.xml) from groupId, artifactId, version and classifier.",
    "បង្កើត URL repository របស់ Maven artifact (jar pom sources javadoc checksum និង maven-metadata.xml) ពី groupId artifactId version និង classifier។",
  ],
  use: [
    "Use it to download or check an artifact by hand, or to write a curl command for a mirror.",
    "ប្រើដើម្បីទាញយក ឬពិនិត្យ artifact ដោយដៃ ឬសរសេរពាក្យបញ្ជា curl សម្រាប់ mirror។",
  ],
  limit: [
    "Follows the standard Maven 2 repository layout. A -SNAPSHOT version is stored with a timestamp in the file name, so its jar URL needs the timestamp from maven-metadata.xml: the metadata URL is given instead. The tool does not check that the artifact exists.",
    "តាមរចនាសម្ព័ន្ធ repository Maven 2 ស្តង់ដារ។ កំណែ -SNAPSHOT ត្រូវរក្សាទុកជាមួយ timestamp ក្នុងឈ្មោះឯកសារ ដូច្នេះ URL jar របស់វាត្រូវការ timestamp ពី maven-metadata.xml៖ ផ្តល់ URL metadata ជំនួស។ ឧបករណ៍មិនពិនិត្យថា artifact មានទេ។",
  ],
  options: [
    opt("groupId", "text", ["Group id, for example org.apache.commons.", "Group id ឧទាហរណ៍ org.apache.commons។"], {
      default: "org.apache.commons",
      required: true,
    }),
    opt("artifactId", "text", ["Artifact id.", "Artifact id។"], { default: "commons-lang3", required: true }),
    opt("version", "text", ["Version.", "កំណែ។"], { default: "3.14.0", required: true }),
    opt("classifier", "text", ["Optional classifier (for example tests).", "classifier ស្រេចចិត្ត (ឧទាហរណ៍ tests)។"], { default: "" }),
    opt("packaging", "text", ["Packaging / file extension of the main file.", "packaging / កន្ទុយឯកសារនៃឯកសារមេ។"], { default: "jar" }),
    opt("baseUrl", "text", ["Repository base URL.", "URL មូលដ្ឋានរបស់ repository។"], { default: "https://repo.maven.apache.org/maven2" }),
  ],
  samples: [
    { groupId: "org.apache.commons", artifactId: "commons-lang3", version: "3.14.0" },
    {
      groupId: "com.example",
      artifactId: "app",
      version: "1.0-SNAPSHOT",
      classifier: "tests",
      baseUrl: "https://repo.example.com/snapshots",
    },
  ],
  related: ["docker-registry-url-parser", "s3-object-url-builder"],
  refs: ["rfc3986"],
  run: (o) => {
    const part = (n: string, re: RegExp, def = "") => {
      const v = (o.str(n, def, true) as string).trim();
      if (!re.test(v)) invalid(n);
      return v;
    };
    const g = part("groupId", /^[A-Za-z0-9_.-]+$/);
    const a = part("artifactId", /^[A-Za-z0-9_.-]+$/);
    const v = part("version", /^[A-Za-z0-9_.+-]+$/);
    const cl = (o.str("classifier", "") ?? "").trim();
    if (cl && !/^[A-Za-z0-9_.-]+$/.test(cl)) invalid("classifier");
    const pk = part("packaging", /^[A-Za-z0-9.]+$/, "jar");
    const base = (o.str("baseUrl", "") ?? "").replace(/\/+$/, "");
    if (!/^https?:\/\/[^\s/?#]+(\/[^\s?#]*)?$/.test(base)) invalid("base URL");
    const dir = `${base}/${g.replace(/\./g, "/")}/${a}/${v}`;
    const file = (suffix: string, ext: string) => `${dir}/${a}-${v}${suffix}.${ext}`;
    const snap = v.endsWith("-SNAPSHOT");
    return {
      main: snap ? null : file(cl ? `-${cl}` : "", pk),
      pom: snap ? null : file("", "pom"),
      sources: snap ? null : file("-sources", "jar"),
      javadoc: snap ? null : file("-javadoc", "jar"),
      sha1: snap ? null : `${file(cl ? `-${cl}` : "", pk)}.sha1`,
      versionMetadata: snap ? `${dir}/maven-metadata.xml` : null,
      artifactMetadata: `${base}/${g.replace(/\./g, "/")}/${a}/maven-metadata.xml`,
      coordinates: `${g}:${a}:${pk}:${cl ? `${cl}:` : ""}${v}`,
      warnings: snap ? ["SNAPSHOT files carry a timestamp: read the version metadata to find the real file name."] : [],
    };
  },
});

const bucketOk = (b: string) =>
  b.length >= 3 && b.length <= 63 && /^[a-z0-9][a-z0-9.-]*[a-z0-9]$/.test(b) && !b.includes("..") && !/^\d+\.\d+\.\d+\.\d+$/.test(b);
const s3Key = (k: string) => k.split("/").map(credEnc).join("/");
const s3Object = tool({
  kh: "កម្មវិធីបង្កើត S3 Object URL",
  ov: [
    "Builds every URL form of an S3 object: virtual-hosted, path-style, the s3:// URI and the AWS CLI command, with bucket-name validation and correct key encoding.",
    "បង្កើតទម្រង់ URL ទាំងអស់នៃ S3 object៖ virtual-hosted path-style URI s3:// និងពាក្យបញ្ជា AWS CLI ជាមួយការផ្ទៀងផ្ទាត់ឈ្មោះ bucket និងការ encode key ត្រឹមត្រូវ។",
  ],
  use: [
    "Use it to build links to public objects, CDN origins or documentation without guessing the regional endpoint.",
    "ប្រើដើម្បីបង្កើតតំណទៅ object សាធារណៈ origin របស់ CDN ឬឯកសារ ដោយមិនទាយ endpoint តាមតំបន់។",
  ],
  limit: [
    "The URL only works for public objects or with a signature; use the presigned URL tool for private ones. Path-style addressing is being phased out by AWS for new buckets. A bucket name with dots breaks the wildcard TLS certificate of virtual-hosted style.",
    "URL ដំណើរការតែសម្រាប់ object សាធារណៈ ឬជាមួយហត្ថលេខា ប្រើឧបករណ៍ presigned URL សម្រាប់ឯកជន។ AWS កំពុងលុបការកំណត់អាសយដ្ឋាន path-style សម្រាប់ bucket ថ្មី។ ឈ្មោះ bucket ដែលមានចំណុចធ្វើឲ្យវិញ្ញាបនបត្រ TLS wildcard នៃ virtual-hosted ខូច។",
  ],
  options: [
    opt("bucket", "text", ["Bucket name.", "ឈ្មោះ bucket។"], { default: "my-bucket", required: true }),
    opt("key", "text", ["Object key (any UTF-8 text).", "object key (អត្ថបទ UTF-8 ណាមួយ)។"], {
      default: "photos/2024/summer trip.jpg",
      required: true,
    }),
    opt("region", "text", ["AWS region, for example eu-west-1.", "តំបន់ AWS ឧទាហរណ៍ eu-west-1។"], { default: "us-east-1" }),
    selD("partition", ["aws", "aws-cn"], "aws", [
      "AWS partition (aws-cn uses amazonaws.com.cn).",
      "AWS partition (aws-cn ប្រើ amazonaws.com.cn)។",
    ]),
    opt("dualstack", "boolean", ["Use the dual-stack (IPv4 and IPv6) endpoint.", "ប្រើ endpoint dual-stack (IPv4 និង IPv6)។"], {
      default: false,
    }),
  ],
  samples: [
    { bucket: "my-bucket", key: "photos/2024/summer trip.jpg", region: "eu-west-1" },
    { bucket: "data.example.com", key: "a+b/c?.txt", region: "cn-north-1", partition: "aws-cn", dualstack: true },
  ],
  related: ["s3-presigned-url-generator", "signed-url-reference", "url-encoder-decoder"],
  refs: ["aws-presigned", "rfc3986"],
  run: (o) => {
    const bucket = o.str("bucket", "", true) as string;
    const key = o.str("key", "", true) as string;
    if (!bucketOk(bucket)) invalid("bucket name (3 to 63 lower-case letters, digits, dots and hyphens, not an IP address)");
    const region = (o.str("region", "us-east-1") ?? "").trim();
    if (!/^[a-z]{2}(?:-[a-z]+)+-\d$/.test(region)) invalid("region");
    if (new TextEncoder().encode(key).length > 1024) invalid("key longer than 1024 bytes");
    const cn = o.choice("partition", ["aws", "aws-cn"], "aws") === "aws-cn";
    const suffix = cn ? "amazonaws.com.cn" : "amazonaws.com";
    const host = `s3${o.bool("dualstack") ? ".dualstack" : ""}.${region}.${suffix}`;
    const k = s3Key(key);
    return {
      virtualHosted: `https://${bucket}.${host}/${k}`,
      pathStyle: `https://${host}/${bucket}/${k}`,
      s3Uri: `s3://${bucket}/${key}`,
      cli: `aws s3 cp "s3://${bucket}/${key.replace(/"/g, '\\"')}" . --region ${region}`,
      warnings: [
        ...(bucket.includes(".")
          ? ["The bucket name contains dots: HTTPS in virtual-hosted style fails certificate validation, use path-style or another name."]
          : []),
        ...(/[\\{}^%`[\]"<>~#|]/.test(key) ? ["The key contains characters AWS recommends avoiding."] : []),
      ],
    };
  },
});

const presigned = tool({
  kh: "កម្មវិធីបង្កើត S3 Presigned URL",
  ov: [
    "Signs an S3 GET, PUT or DELETE request locally with AWS Signature Version 4 (query string authentication) and returns a time-limited URL. Verified against the AWS documentation test vector.",
    "ចុះហត្ថលេខាលើសំណើ S3 GET PUT ឬ DELETE នៅក្នុង browser ដោយ AWS Signature Version 4 (query string authentication) ហើយត្រឡប់ URL មានកំណត់ពេល។ បានផ្ទៀងផ្ទាត់ជាមួយវ៉ិចទ័រតេស្តក្នុងឯកសារ AWS។",
  ],
  use: [
    "Use it to understand and debug presigned URLs or to produce a short-lived download link for a test bucket.",
    "ប្រើដើម្បីយល់ និងបំបាត់កំហុស presigned URL ឬបង្កើតតំណទាញយកអាយុខ្លីសម្រាប់ bucket សាកល្បង។",
  ],
  limit: [
    "The secret key is used only inside this tab through WebCrypto, is never put in the URL or the output and is never stored in the history. The resulting URL itself grants access until it expires, so treat it as a secret. Prefer an IAM role with the least privilege and a short expiry (at most 7 days; temporary credentials expire sooner).",
    "secret key ត្រូវបានប្រើតែក្នុង tab នេះតាម WebCrypto មិនដាក់ក្នុង URL ឬលទ្ធផល ហើយមិនរក្សាទុកក្នុងប្រវត្តិទេ។ URL ដែលបានមកផ្តល់សិទ្ធិចូលប្រើរហូតដល់ផុតកំណត់ ដូច្នេះចាត់ទុកជាសម្ងាត់។ ចូលចិត្ត IAM role ដែលមានសិទ្ធិតិចបំផុត និងពេលផុតកំណត់ខ្លី (យ៉ាងច្រើន ៧ ថ្ងៃ credential បណ្តោះអាសន្នផុតមុន)។",
  ],
  sensitive: true,
  options: [
    selD("method", ["GET", "PUT", "DELETE", "HEAD"], "GET", ["HTTP method the URL will be used with.", "HTTP method ដែល URL នឹងត្រូវប្រើ។"]),
    opt("bucket", "text", ["Bucket name.", "ឈ្មោះ bucket។"], { default: "examplebucket", required: true }),
    opt("key", "text", ["Object key.", "object key។"], { default: "test.txt", required: true }),
    opt("region", "text", ["AWS region.", "តំបន់ AWS។"], { default: "us-east-1" }),
    opt("accessKeyId", "text", ["Access key id.", "Access key id។"], { default: "AKIAIOSFODNN7EXAMPLE", required: true }),
    opt("secretAccessKey", "password", ["Secret access key (stays in this tab).", "Secret access key (នៅក្នុង tab នេះ)។"], {
      default: "",
      required: true,
    }),
    opt(
      "sessionToken",
      "password",
      ["Session token of temporary credentials (optional).", "Session token នៃ credential បណ្តោះអាសន្ន (ស្រេចចិត្ត)។"],
      { default: "" },
    ),
    opt("expires", "number", ["Validity in seconds, 1 to 604800.", "រយៈពេលជាវិនាទី ១ ដល់ ៦០៤៨០០។"], { default: 3600, min: 1, max: 604800 }),
    opt(
      "datetime",
      "text",
      ["Signing time as YYYYMMDDTHHMMSSZ or ISO 8601; empty uses now.", "ពេលចុះហត្ថលេខា YYYYMMDDTHHMMSSZ ឬ ISO 8601 ទទេប្រើពេលបច្ចុប្បន្ន។"],
      { default: "" },
    ),
    selD("style", ["virtual", "virtual-global", "path"], "virtual", [
      "virtual-hosted regional host, virtual-hosted global host (bucket.s3.amazonaws.com), or path-style.",
      "host តំបន់បែប virtual-hosted host សកលបែប virtual-hosted (bucket.s3.amazonaws.com) ឬ path-style។",
    ]),
    opt(
      "query",
      "textarea",
      [
        "Extra signed query parameters, one name=value per line (for example response-content-disposition).",
        "query parameter បន្ថែមដែលត្រូវចុះហត្ថលេខា មួយ name=value ក្នុងមួយបន្ទាត់ (ឧទាហរណ៍ response-content-disposition)។",
      ],
      { default: "" },
    ),
  ],
  samples: [
    {
      method: "GET",
      bucket: "examplebucket",
      key: "test.txt",
      region: "us-east-1",
      accessKeyId: "AKIAIOSFODNN7EXAMPLE",
      secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      expires: 86400,
      datetime: "20130524T000000Z",
      style: "virtual-global",
    },
    {
      method: "PUT",
      bucket: "uploads-bucket",
      key: "reports/2024 Q1.pdf",
      region: "eu-west-1",
      accessKeyId: "AKIAIOSFODNN7EXAMPLE",
      secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      expires: 900,
      datetime: "2024-03-01T10:00:00Z",
      style: "virtual",
      query: "response-content-type=application/pdf",
    },
  ],
  related: ["s3-object-url-builder", "signed-url-reference", "signed-url-validator"],
  refs: ["aws-sigv4", "aws-presigned"],
  run: async (o) => {
    const bucket = o.str("bucket", "", true) as string;
    if (!bucketOk(bucket)) invalid("bucket name");
    const key = (o.str("key", "", true) as string).replace(/^\/+/, "");
    const region = (o.str("region", "us-east-1") ?? "").trim();
    if (!/^[a-z]{2}(?:-[a-z]+)+-\d$/.test(region)) invalid("region");
    const accessKeyId = (o.str("accessKeyId", "", true) as string).trim();
    if (!/^[A-Z0-9]{16,128}$/.test(accessKeyId)) invalid("access key id");
    const secretKey = o.str("secretAccessKey", "", true) as string;
    const style = o.choice("style", ["virtual", "virtual-global", "path"], "virtual");
    const dt = (o.str("datetime", "") ?? "").trim();
    const ms = dt ? (parseAmzDate(dt) ?? Date.parse(dt)) : Date.now();
    if (!Number.isFinite(ms)) invalid("datetime");
    const amzDate = formatAmzDate(ms);
    const expires = o.int("expires", 3600, 1, 604800);
    const host =
      style === "path"
        ? `s3.${region}.amazonaws.com`
        : style === "virtual-global"
          ? `${bucket}.s3.amazonaws.com`
          : `${bucket}.s3.${region}.amazonaws.com`;
    const path = style === "path" ? `/${bucket}/${key}` : `/${key}`;
    const extra = paramList(o.str("query", "") ?? "");
    const token = (o.str("sessionToken", "") ?? "").trim();
    const r = await sigV4Presign({
      method: o.choice("method", ["GET", "PUT", "DELETE", "HEAD"], "GET"),
      host,
      path,
      region,
      service: "s3",
      accessKeyId,
      secretKey,
      amzDate,
      expires,
      ...(token ? { sessionToken: token } : {}),
      extraQuery: extra,
    });
    const url = `https://${host}${path.split("/").map(credEnc).join("/")}?${r.query}`;
    return {
      url,
      expiresAt: new Date(ms + expires * 1000).toISOString(),
      signature: r.signature,
      canonicalRequest: r.canonicalRequest,
      stringToSign: r.stringToSign,
      warnings: [
        "Anyone who has this URL can perform the signed request until it expires: treat it as a secret.",
        ...(expires > 86400 ? ["Validity above 24 hours: prefer a shorter expiry."] : []),
        ...(token ? ["Temporary credentials: the URL stops working when the session token expires, whatever the expiry says."] : []),
      ],
    };
  },
});

export const protocolTools: Record<string, UrlTool> = {
  ...dbProtocolTools,
  "data-uri-builder": dataUri,
  "blob-url-reference": blobRef,
  "file-uri-builder": fileBuilder,
  "file-uri-parser": fileParser,
  "ftp-url-builder": ftpLike("ftp"),
  "sftp-url-builder": ftpLike("sftp"),
  "websocket-url-builder": websocket,
  "git-repository-url-converter": gitTool("any"),
  "git-ssh-to-https-url-converter": gitTool("ssh2https"),
  "git-https-to-ssh-url-converter": gitTool("https2ssh"),
  "docker-registry-url-parser": dockerRef,
  "maven-repository-url-builder": maven,
  "s3-object-url-builder": s3Object,
  "s3-presigned-url-generator": presigned,
};
