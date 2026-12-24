/* ASN.1, PEM and X.509 tools (all parsing happens in the tab; certificates and keys are never sent anywhere). */
import {
  ASN1_LIMITS,
  OID_COUNT,
  decodeOid,
  flatten,
  intValue,
  oidName,
  parseAsn1,
  readCertificate,
  tagName,
  treeText,
  type Asn1Node,
} from "../core/asn1";
import { encodeBase } from "../core/base-codecs";
import { toHex, checkBytes, wrapLines } from "../core/bytes";
import { fail, type Pair } from "../core/errors";
import { derFromAny, parsePem, writePem } from "../core/pem";
import { parseBytes, formatBytes, type ByteFormat } from "../core/io";
import { binaryOut, bool, num, sel, str, textOut, textTool, type EncTool } from "../core/spec";

export const SAMPLE_CERT = `-----BEGIN CERTIFICATE-----
MIICRzCCAe2gAwIBAgIUfDnpyZfEZsxfV9t0DJvgr/9EHMMwCgYIKoZIzj0EAwIw
RDELMAkGA1UEBhMCS0gxGTAXBgNVBAoMEFNoYWRvd1Rvb2xzIERlbW8xGjAYBgNV
BAMMEWRlbW8uZXhhbXBsZS50ZXN0MB4XDTI2MTIyMzE2MjgyMloXDTM2MTIyMDE2
MjgyMlowRDELMAkGA1UEBhMCS0gxGTAXBgNVBAoMEFNoYWRvd1Rvb2xzIERlbW8x
GjAYBgNVBAMMEWRlbW8uZXhhbXBsZS50ZXN0MFkwEwYHKoZIzj0CAQYIKoZIzj0D
AQcDQgAEiRoEn3KOg4ZxUuSfBPHrCvwpfW5nQvHAnL2JZjt8ESsoprykA92HqVMD
0q8bPXzOSwWjM0XUpUMx6UnvVzDnY6OBvDCBuTAMBgNVHRMBAf8EAjAAMA4GA1Ud
DwEB/wQEAwIFoDAdBgNVHSUEFjAUBggrBgEFBQcDAQYIKwYBBQUHAwIwWwYDVR0R
BFQwUoIRZGVtby5leGFtcGxlLnRlc3SCDiouZXhhbXBsZS50ZXN0hwTAAAIHgRBv
cHNAZXhhbXBsZS50ZXN0hhVodHRwczovL2V4YW1wbGUudGVzdC8wHQYDVR0OBBYE
FBvWkLfcBeHoC3/kr8ktUhdvkoJbMAoGCCqGSM49BAMCA0gAMEUCIQDhzrEqG7dA
wPoe8E8dA1o1WiLAV4pWVFw9F2fo+DkaPQIgcrp47J0AIEFv615nswvVyA1lNGj6
sHpLxu7xJ9tNyCw=
-----END CERTIFICATE-----`;

const E_ASN: Pair = ["Cannot read this data: {detail}.", "មិនអាចអានទិន្នន័យនេះបានទេ៖ {detail}។"];
const PRIVATE_WARN: Pair = [
  "This looks like a PRIVATE KEY. Everything stays in your browser, but never paste real private keys into web pages.",
  "នេះមើលទៅដូចជា PRIVATE KEY។ អ្វីៗនៅក្នុងកម្មវិធីរុករក ប៉ុន្តែកុំបិទភ្ជាប់សោឯកជនពិតក្នុងគេហទំព័រ។",
];

const FORMAT = sel("format", ["auto", "hex", "base64", "pem"], "auto", [
  "How the input is written. Auto accepts PEM, hex or Base64.",
  "របៀបសរសេរទិន្នន័យចូល។ Auto ទទួល PEM, hex ឬ Base64។",
]);

function readInput(text: string, format: string): { bytes: Uint8Array; label?: string } {
  let r: { bytes: Uint8Array; label?: string };
  if (format === "hex") r = { bytes: parseBytes(text, "hex") };
  else if (format === "base64") r = { bytes: parseBytes(text, "base64") };
  else if (format === "pem") {
    const b = parsePem(text);
    if (!b.length) return fail("NO_PEM", E_ASN, { detail: "no -----BEGIN ...----- block found" });
    r = { bytes: b[0].bytes, label: b[0].label };
  } else r = derFromAny(text);
  if (!r.bytes.length) fail("EMPTY_INPUT", E_ASN, { detail: "no bytes found" });
  checkBytes(r.bytes.length);
  return r;
}

const SMALL_SEQ = "301702010106092a864886f70d01010105000c05536f6b6861";

function stats(nodes: Asn1Node[], rows: ReturnType<typeof flatten>) {
  const oids = new Set<string>();
  const counts: Record<string, number> = {};
  const walk = (n: Asn1Node) => {
    counts[tagName(n)] = (counts[tagName(n)] ?? 0) + 1;
    if (n.cls === 0 && n.tag === 6) oids.add(decodeOid(n.content));
    n.children.forEach(walk);
  };
  nodes.forEach(walk);
  return {
    elements: rows.length,
    maxDepth: Math.max(...rows.map((r) => r.depth)),
    indefinite: rows.filter((r) => r.tag.includes("indefinite")).length,
    oids: [...oids].map((o) => `${o}${oidName(o) ? ` (${oidName(o)})` : ""}`),
    counts,
  };
}

function derLabel(der: Uint8Array): string | null {
  let top: Asn1Node[];
  try {
    top = parseAsn1(der, { maxDepth: 12, maxNodes: 4000 });
  } catch {
    return null;
  }
  const n = top[0];
  if (top.length !== 1 || !n || n.tag !== 16 || n.cls !== 0) return null;
  const c = n.children;
  const isInt = (x?: Asn1Node) => !!x && x.cls === 0 && x.tag === 2;
  const isSeq = (x?: Asn1Node) => !!x && x.cls === 0 && x.tag === 16;
  if (c.length === 3 && isSeq(c[0]) && isSeq(c[1]) && c[2].tag === 3) {
    const t = c[0].children;
    if (t.length === 4 && isInt(t[0]) && intValue(t[0].content) === 0n && t[3].cls === 2) return "CERTIFICATE REQUEST";
    if (t.length >= 6 && (t[0].cls === 2 || isInt(t[0]))) return "CERTIFICATE";
  }
  if (c.length === 2 && isSeq(c[0]) && c[1].tag === 3 && c[0].children[0]?.tag === 6) return "PUBLIC KEY";
  if (c.length === 2 && isSeq(c[0]) && c[1].tag === 4 && c[0].children[0]?.tag === 6) return "ENCRYPTED PRIVATE KEY";
  if (c.length >= 3 && isInt(c[0]) && isSeq(c[1]) && c[2].tag === 4) return "PRIVATE KEY";
  if (c.length === 9 && c.every((x) => isInt(x))) return "RSA PRIVATE KEY";
  if (c.length === 2 && isInt(c[0]) && isInt(c[1])) return "RSA PUBLIC KEY";
  if (c.length >= 2 && isInt(c[0]) && intValue(c[0].content) === 1n && c[1].tag === 4) return "EC PRIVATE KEY";
  return null;
}

const OUT_FORMATS = ["hex", "base64", "file"] as const;

export const ASN1_TOOLS: Record<string, EncTool> = {
  "asn-1-decoder": textTool(
    {
      nameKh: "ASN.1 ឌីកូដ",
      desc: [
        "Decodes BER/DER data (hex, Base64 or PEM) into a flat element table with tags, lengths, constructed flags, readable values and names for about 190 common OIDs.",
        "ឌីកូដទិន្នន័យ BER/DER (hex, Base64 ឬ PEM) ជាតារាងធាតុ ជាមួយ tag ប្រវែង តម្លៃអាចអាន និងឈ្មោះ OID ទូទៅ។",
      ],
      use: [
        "Use this for a table you can filter and copy; use the Structure Viewer for an indented tree with byte offsets, and the Certificate decoder for X.509 fields.",
        "ប្រើសម្រាប់តារាងដែលអាចចម្លង។ ប្រើ Structure Viewer សម្រាប់ដើមឈើ និង Certificate decoder សម្រាប់ X.509។",
      ],
      options: [
        FORMAT,
        bool("nested", true, [
          "Look inside OCTET STRING and BIT STRING values for encapsulated DER (extensions, keys).",
          "មើលក្នុង OCTET STRING និង BIT STRING ដើម្បីរក DER ដែលនៅក្នុង។",
        ]),
        num("maxRows", 2000, 10, 20000, ["Largest number of rows to show.", "ចំនួនជួរដេកច្រើនបំផុតដែលត្រូវបង្ហាញ។"]),
      ],
      samples: [{ input: SMALL_SEQ }, { input: SAMPLE_CERT, options: { nested: true, maxRows: 40 } }],
      limits: [
        `Definite and indefinite lengths up to 4 length bytes, depth ${ASN1_LIMITS.maxDepth} and ${ASN1_LIMITS.maxNodes} elements. The OID table has ${OID_COUNT} common entries; others show as dotted numbers. Nested-DER detection is a heuristic.`,
        "ប្រវែងកំណត់ និងមិនកំណត់ ជម្រៅ 40 និង 50,000 ធាតុ។ ការរកឃើញ DER ដែលនៅក្នុងគឺជាការទាយ។",
      ],
      ui: { inputLanguage: "text", outputLanguage: "json" },
    },
    (text, o) => {
      const { bytes } = readInput(text, o.choice("format", ["auto", "hex", "base64", "pem"] as const, "auto"));
      const nodes = parseAsn1(bytes);
      const rows = flatten(nodes, o.bool("nested", true));
      const max = o.int("maxRows", 2000, 10, 20000);
      const st = stats(nodes, rows);
      return {
        bytes: bytes.length,
        topLevelElements: nodes.length,
        elements: st.elements,
        maxDepth: st.maxDepth,
        indefiniteLength: st.indefinite,
        oids: st.oids,
        rowsShown: Math.min(max, rows.length),
        rows: rows.slice(0, max).map((r) => ({
          offset: r.offset,
          depth: r.depth,
          tag: r.tag,
          headerBytes: r.headerLen,
          length: r.length,
          constructed: r.constructed,
          value: r.value,
        })),
      };
    },
  ),

  "asn-1-structure-viewer": textTool(
    {
      nameKh: "ឧបករណ៍មើលរចនាសម្ព័ន្ធ ASN.1",
      desc: [
        "Draws BER/DER data as an indented tree with byte offset, header and content lengths, decoded values and encapsulated structures, plus summary statistics.",
        "គូរទិន្នន័យ BER/DER ជាដើមឈើចូលបន្ទាត់ ជាមួយ offset ប្រវែង តម្លៃ និងស្ថិតិសង្ខេប។",
      ],
      use: [
        "Use this to read structure and find byte positions (like openssl asn1parse); use the ASN.1 Decoder for a sortable table.",
        "ប្រើដើម្បីអានរចនាសម្ព័ន្ធ និងរកទីតាំងបៃ។ ប្រើ ASN.1 Decoder សម្រាប់តារាង។",
      ],
      options: [
        FORMAT,
        bool("nested", true, [
          "Show DER hidden inside OCTET STRING and BIT STRING values.",
          "បង្ហាញ DER ដែលលាក់ក្នុង OCTET STRING និង BIT STRING។",
        ]),
        bool("hexPreview", false, [
          "Append a short hex preview of each primitive element's content.",
          "បន្ថែមការមើល hex ខ្លីនៃមាតិកាធាតុ primitive នីមួយៗ។",
        ]),
      ],
      samples: [{ input: SMALL_SEQ }, { input: "30800201010c05536f6b68610000", options: { hexPreview: true } }],
      limits: [
        "Each line reads offset:header+length, then the tag and value. Same parser limits as the decoder.",
        "បន្ទាត់នីមួយៗអាន offset:header+length បន្ទាប់មក tag និងតម្លៃ។",
      ],
      ui: { inputLanguage: "text", outputLanguage: "text" },
    },
    (text, o) => {
      const { bytes } = readInput(text, o.choice("format", ["auto", "hex", "base64", "pem"] as const, "auto"));
      const nodes = parseAsn1(bytes);
      const rows = flatten(nodes, o.bool("nested", true));
      if (rows.length > 20000) fail("TOO_BIG", E_ASN, { detail: "more than 20000 elements to draw" });
      let tree = treeText(rows);
      if (o.bool("hexPreview")) {
        const lines = tree.split("\n");
        const prim = new Map(rows.map((r, i) => [i, r]));
        const hexAt = (off: number, len: number, hl: number) =>
          toHex(bytes.subarray(off + hl, off + hl + Math.min(len, 12)), " ") + (len > 12 ? " …" : "");
        tree = lines
          .map((l, i) =>
            prim.get(i)?.constructed ? l : `${l}   [${hexAt(prim.get(i)!.offset, prim.get(i)!.length, prim.get(i)!.headerLen)}]`,
          )
          .join("\n");
      }
      const st = stats(nodes, rows);
      return textOut(tree, "asn1-tree.txt", {
        bytes: bytes.length,
        elements: st.elements,
        maxDepth: st.maxDepth,
        topLevel: nodes.length,
        oids: st.oids.length,
      });
    },
  ),

  "pem-encoder-decoder": textTool(
    {
      nameKh: "PEM អ៊ិនកូដ / ឌីកូដ",
      desc: [
        "Wraps bytes in PEM armor (RFC 7468: label, 64-column Base64) or reads every PEM block of a text, flagging encrypted and private keys.",
        "ព័ទ្ធបៃក្នុង PEM (RFC 7468៖ label, Base64 64 ជួរឈរ) ឬអានប្លុក PEM ទាំងអស់ និងដាក់ទង់សោឯកជន ឬអ៊ិនគ្រីប។",
      ],
      use: [
        "Use this for any PEM label and for files with several blocks; DER to PEM guesses the label for you and PEM to DER extracts one block's bytes.",
        "ប្រើសម្រាប់ label PEM ណាមួយ និងឯកសារមានប្លុកច្រើន។",
      ],
      options: [
        sel("mode", ["encode", "decode"], "encode"),
        sel("format", ["hex", "base64", "utf8"], "hex", [
          "How the raw bytes are written (input when encoding, output when decoding).",
          "របៀបសរសេរបៃឆៅ (ចូលពេលអ៊ិនកូដ ចេញពេលឌីកូដ)។",
        ]),
        str("label", "DATA", ["PEM label such as CERTIFICATE or PUBLIC KEY (encode).", "label PEM ដូចជា CERTIFICATE ឬ PUBLIC KEY (អ៊ិនកូដ)។"]),
        sel("lineEnding", ["lf", "crlf"], "lf", ["Line break in the generated PEM.", "ការបំបែកបន្ទាត់ក្នុង PEM ដែលបង្កើត។"]),
        bool("strict", false, [
          "Decode: demand matching labels, 64-column lines and no text outside the blocks.",
          "ឌីកូដ៖ តម្រូវ label ដូចគ្នា បន្ទាត់ 64 ជួរឈរ និងគ្មានអត្ថបទក្រៅប្លុក។",
        ]),
      ],
      samples: [
        { input: "48656c6c6f2c2050454d21", options: { label: "demo message" } },
        { input: SAMPLE_CERT, options: { mode: "decode", format: "hex", strict: true } },
      ],
      limits: [
        "Legacy encryption headers (Proc-Type, DEK-Info) are reported but nothing is decrypted. Everything stays in the browser, yet do not paste real private keys.",
        "header ការអ៊ិនគ្រីបបុរាណត្រូវបានរាយការណ៍ ប៉ុន្តែមិនឌីគ្រីបទេ។ កុំបិទភ្ជាប់សោឯកជនពិត។",
      ],
      ui: { inputLanguage: "text", outputLanguage: "text" },
    },
    (text, o) => {
      const fmt = o.choice("format", ["hex", "base64", "utf8"] as const, "hex") as ByteFormat;
      const eol = o.choice("lineEnding", ["lf", "crlf"] as const, "lf") === "crlf" ? "\r\n" : "\n";
      if (o.choice("mode", ["encode", "decode"] as const, "encode") === "encode") {
        const b = parseBytes(text, fmt);
        checkBytes(b.length);
        const pem = writePem(o.str("label") ?? "DATA", b, eol);
        return textOut(pem, "data.pem", {
          label: (o.str("label") ?? "DATA").toUpperCase(),
          bytes: b.length,
          lines: pem.split(eol).length - 1,
        });
      }
      const blocks = parsePem(text, o.bool("strict"));
      if (!blocks.length) fail("NO_PEM", E_ASN, { detail: "no -----BEGIN ...----- block found" });
      if (blocks.length > 200) fail("TOO_MANY", E_ASN, { detail: "more than 200 PEM blocks" });
      const out = blocks
        .map((b) => `${blocks.length > 1 ? `# ${b.label} (${b.bytes.length} bytes)\n` : ""}${formatBytes(b.bytes, fmt, { sep: "none" })}`)
        .join("\n\n");
      const priv = blocks.some((b) => b.isPrivateKey);
      return textOut(out, "pem-decoded.txt", {
        blocks: blocks.length,
        labels: blocks.map((b) => b.label).join(", "),
        bytes: blocks.reduce((n, b) => n + b.bytes.length, 0),
        encrypted: blocks.some((b) => b.encrypted),
        privateKey: priv,
        warning: priv ? PRIVATE_WARN[0] : "",
      });
    },
  ),

  "der-to-pem": textTool(
    {
      nameKh: "DER ទៅ PEM",
      desc: [
        "Wraps DER bytes (hex or Base64) as PEM, guessing the label (CERTIFICATE, PUBLIC KEY, PRIVATE KEY, CERTIFICATE REQUEST ...) from the ASN.1 structure when you leave it on auto.",
        "ព័ទ្ធបៃ DER (hex ឬ Base64) ជា PEM ដោយទាយ label ពីរចនាសម្ព័ន្ធ ASN.1។",
      ],
      use: [
        "Use this when you have raw DER and need a PEM file; use PEM Encoder / Decoder for arbitrary labels and bytes.",
        "ប្រើនៅពេលមាន DER ឆៅ ហើយត្រូវការ PEM។",
      ],
      options: [
        sel("format", ["hex", "base64"], "hex", ["How the DER is written.", "របៀបសរសេរ DER។"]),
        str("label", "auto", ["PEM label, or auto to detect it.", "label PEM ឬ auto ដើម្បីរកឃើញ។"]),
      ],
      samples: [
        {
          input:
            "3059301306072a8648ce3d020106082a8648ce3d03010703420004891a049f728e83867152e49f04f1eb0afc297d6e6742f1c09cbd89663b7c112b28a6bca403dd87a95303d2af1b3d7cce4b05a33345d4a54331e949ef5730e763",
        },
        { input: "MAMCAQE=", options: { format: "base64", label: "test data" } },
      ],
      limits: [
        "The input must be valid DER/BER when the label is auto; with an explicit label any bytes are wrapped.",
        "ទិន្នន័យត្រូវតែជា DER/BER ត្រឹមត្រូវពេល label ជា auto។",
      ],
      ui: { inputLanguage: "text", outputLanguage: "text" },
    },
    (text, o) => {
      const b = parseBytes(text, o.choice("format", ["hex", "base64"] as const, "hex"));
      if (!b.length) fail("EMPTY_INPUT", E_ASN, { detail: "no bytes found" });
      checkBytes(b.length);
      let label = (o.str("label") ?? "auto").trim();
      if (label.toLowerCase() === "auto") {
        const g = derLabel(b);
        if (!g) fail("NO_LABEL", E_ASN, { detail: "the structure is not a known certificate or key; choose a label yourself" });
        label = g!;
      }
      const pem = writePem(label, b);
      return textOut(pem, "data.pem", {
        label: label.toUpperCase(),
        bytes: b.length,
        privateKey: /PRIVATE KEY/i.test(label),
        warning: /PRIVATE KEY/i.test(label) ? PRIVATE_WARN[0] : "",
      });
    },
  ),

  "pem-to-der": textTool(
    {
      nameKh: "PEM ទៅ DER",
      desc: [
        "Extracts the DER bytes of a PEM block as hex, Base64 or a downloadable .der file, and tells you the label and whether the block is encrypted.",
        "ស្រង់បៃ DER នៃប្លុក PEM ជា hex, Base64 ឬឯកសារ .der និងប្រាប់ label។",
      ],
      use: [
        "Use this to get raw bytes out of a PEM file; to read several blocks at once use PEM Encoder / Decoder.",
        "ប្រើដើម្បីទាញបៃឆៅពី PEM។ ប្លុកច្រើនប្រើ PEM Encoder / Decoder។",
      ],
      options: [
        sel("output", [...OUT_FORMATS], "hex", [
          "Result format: hex text, Base64 text or a binary .der file.",
          "ទម្រង់លទ្ធផល៖ hex, Base64 ឬឯកសារ .der។",
        ]),
        num("block", 1, 1, 200, [
          "Which PEM block to take when the text has several (1 = first).",
          "ប្លុក PEM ណាមួយត្រូវយក នៅពេលមានច្រើន (1 = ទីមួយ)។",
        ]),
      ],
      samples: [{ input: SAMPLE_CERT }, { input: "-----BEGIN DATA-----\nMAMCAQE=\n-----END DATA-----", options: { output: "base64" } }],
      limits: [
        "Encrypted PEM (Proc-Type, ENCRYPTED PRIVATE KEY) is extracted as is and never decrypted.",
        "PEM ដែលអ៊ិនគ្រីបត្រូវបានស្រង់ដូចដែលមាន មិនឌីគ្រីបទេ។",
      ],
      ui: { inputLanguage: "text", outputLanguage: "text" },
    },
    (text, o) => {
      const blocks = parsePem(text);
      if (!blocks.length) fail("NO_PEM", E_ASN, { detail: "no -----BEGIN ...----- block found" });
      const idx = o.int("block", 1, 1, 200);
      const b = blocks[idx - 1];
      if (!b) fail("NO_BLOCK", E_ASN, { detail: `the text has ${blocks.length} block(s), not ${idx}` });
      const meta = {
        label: b.label,
        bytes: b.bytes.length,
        blocks: blocks.length,
        encrypted: b.encrypted,
        privateKey: b.isPrivateKey,
        warning: b.isPrivateKey ? PRIVATE_WARN[0] : "",
      };
      const out = o.choice("output", OUT_FORMATS, "hex");
      if (out === "file") return binaryOut(b.bytes, "data.der", "application/octet-stream", meta);
      return textOut(out === "hex" ? toHex(b.bytes) : wrapLines(encodeBase("base64", b.bytes), 64), "data.der.txt", meta);
    },
  ),

  "certificate-base64-decoder": textTool(
    {
      nameKh: "ឧបករណ៍ឌីកូដវិញ្ញាបនបត្រ Base64",
      desc: [
        "Reads an X.509 certificate from PEM, bare Base64 or hex and shows subject, issuer, validity (with days left), serial, SAN, key usage, extensions, signature algorithm, public key and SHA-256 fingerprint.",
        "អានវិញ្ញាបនបត្រ X.509 ពី PEM, Base64 ឬ hex ហើយបង្ហាញ subject, issuer, សុពលភាព, serial, SAN, key usage, extensions, algorithm ហត្ថលេខា, public key និង SHA-256 fingerprint។",
      ],
      use: [
        "Use this to read a certificate you already have; it does not contact servers or check trust chains. For arbitrary ASN.1 use the ASN.1 tools.",
        "ប្រើដើម្បីអានវិញ្ញាបនបត្រដែលមានស្រាប់។ វាមិនទាក់ទងម៉ាស៊ីនមេ ឬពិនិត្យខ្សែសង្វាក់ទុកចិត្តទេ។",
      ],
      options: [
        FORMAT,
        num("index", 1, 1, 50, [
          "Which certificate to read when the PEM is a bundle (1 = first).",
          "វិញ្ញាបនបត្រណាមួយត្រូវអាន ពេល PEM ជាបណ្តុំ (1 = ទីមួយ)។",
        ]),
        str("now", "", [
          "Reference time for the validity check: ISO date or Unix seconds. Empty uses the current time.",
          "ពេលយោងសម្រាប់ពិនិត្យសុពលភាព។ ទទេ ប្រើពេលបច្ចុប្បន្ន។",
        ]),
      ],
      samples: [
        { input: SAMPLE_CERT, options: { now: "2027-06-01T00:00:00Z" } },
        {
          input: SAMPLE_CERT.replace(/-----[A-Z ]+-----/g, "").replace(/\s+/g, ""),
          options: { format: "base64", now: "2037-01-01T00:00:00Z" },
        },
      ],
      limits: [
        "Reads X.509 v1-v3 structure only: signatures and trust chains are not verified, revocation is not checked and nothing is fetched. Unknown extensions are shown as hex.",
        "មិនផ្ទៀងផ្ទាត់ហត្ថលេខា ខ្សែសង្វាក់ទុកចិត្ត ឬ revocation ទេ ហើយមិនទាញយកអ្វីទេ។",
      ],
      ui: { inputLanguage: "text", outputLanguage: "json" },
    },
    (text, o) => {
      const idx = o.int("index", 1, 1, 50);
      const fmt = o.choice("format", ["auto", "hex", "base64", "pem"] as const, "auto");
      let der: Uint8Array;
      let total = 1;
      if ((fmt === "auto" || fmt === "pem") && text.includes("-----BEGIN")) {
        const certs = parsePem(text).filter((b) => /CERTIFICATE/.test(b.label) && !/REQUEST/.test(b.label));
        if (!certs.length) fail("NO_CERT", E_ASN, { detail: "the PEM has no CERTIFICATE block" });
        total = certs.length;
        if (!certs[idx - 1]) fail("NO_CERT", E_ASN, { detail: `the PEM has ${certs.length} certificate(s), not ${idx}` });
        der = certs[idx - 1].bytes;
      } else der = readInput(text, fmt).bytes;
      const c = readCertificate(der);
      const nowRaw = o.str("now");
      const nowMs = nowRaw ? (/^-?\d+(\.\d+)?$/.test(nowRaw.trim()) ? Number(nowRaw) * 1000 : Date.parse(nowRaw)) : Date.now();
      if (Number.isNaN(nowMs)) fail("BAD_NOW", E_ASN, { detail: "the reference time must be an ISO date or Unix seconds" });
      const from = Date.parse(c.notBefore);
      const to = Date.parse(c.notAfter);
      const days = Math.floor((to - nowMs) / 86_400_000);
      const status = nowMs < from ? "not yet valid" : nowMs > to ? "expired" : "valid";
      const warnings: string[] = [];
      if (status !== "valid") warnings.push(`The certificate is ${status} at the reference time`);
      else if (days < 30) warnings.push(`Expires in ${days} day(s)`);
      if (/md5|sha1/i.test(c.signatureAlgorithm)) warnings.push(`Weak signature algorithm ${c.signatureAlgorithm}`);
      if (/^rsa/i.test(c.publicKeyAlgorithm) && c.publicKeyBits < 2048) warnings.push(`RSA key of ${c.publicKeyBits} bits is too small`);
      if (!c.subjectAltNames.length && !c.isCa)
        warnings.push("No subjectAltName: modern browsers ignore the common name for host matching");
      if (c.selfSigned) warnings.push("Self-signed (issuer equals subject): it is trusted only if you add it yourself");
      if ((to - from) / 86_400_000 > 398 && c.extKeyUsage.includes("serverAuth"))
        warnings.push("Validity is longer than 398 days, the limit for publicly trusted TLS certificates");
      return {
        subject: c.subject,
        issuer: c.issuer,
        status,
        daysRemaining: days,
        notBefore: c.notBefore,
        notAfter: c.notAfter,
        serialNumber: c.serialNumber,
        version: c.version,
        signatureAlgorithm: c.signatureAlgorithm,
        publicKey: c.publicKeyDetail,
        publicKeyBits: c.publicKeyBits,
        isCa: c.isCa,
        selfSigned: c.selfSigned,
        subjectAltNames: c.subjectAltNames,
        keyUsage: c.keyUsage,
        extendedKeyUsage: c.extKeyUsage,
        sha256Fingerprint: c.sha256Fingerprint,
        sha1Fingerprint: c.sha1Fingerprint,
        certificatesInInput: total,
        warnings,
        extensions: c.extensions.map((e) => ({
          oid: e.oid,
          name: e.name,
          critical: e.critical,
          value: typeof e.value === "string" ? e.value : JSON.stringify(e.value),
        })),
      };
    },
  ),
};
