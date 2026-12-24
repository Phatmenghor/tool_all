/* Data URI tools (RFC 2397): generator, parser, validator and file / image converters. */
import { formatSize, utf8 } from "../core/bytes";
import { fail, type Pair } from "../core/errors";
import { buildDataUri, capOutput, dataUriBytes, MIME_RE, parseDataUri, safeFileName, baseName } from "../core/filebytes";
import { binaryOut, bool, fileTool, sel, str, textOut, textTool, type EncTool } from "../core/spec";
import { replaceLoneSurrogates } from "../core/utf";
import { bigTextTool, KINDS, SAMPLE, typeInfo, type Kind } from "./files-common";

const T = (en: string, kh: string): Pair => [en, kh];

const WRAP = sel("wrap", ["none", "css-url", "img-tag"], "none", [
  'Wrap the URI for direct use: none, CSS url("...") or an <img src> tag.',
  'ដាក់ URI ក្នុងទម្រង់ប្រើបានភ្លាម៖ គ្មាន, url("...") របស់ CSS ឬស្លាក <img src>។',
]);
const ENCODING = sel("encoding", ["base64", "percent"], "base64", [
  "Payload encoding: base64 (any data) or percent (readable and smaller for text such as SVG).",
  "ការអ៊ិនកូដទិន្នន័យ៖ base64 (ទិន្នន័យណាក៏បាន) ឬ percent (អានបាន និងតូចជាងសម្រាប់អត្ថបទដូចជា SVG)។",
]);

const applyWrap = (uri: string, w: string): string =>
  w === "css-url" ? `url("${uri}")` : w === "img-tag" ? `<img src="${uri}" alt="">` : uri;

function toDataUri(kind: Kind, nameKh: string, desc: Pair, use: Pair, file: { name: string; type: string; base64: string }): EncTool {
  const spec = KINDS[kind];
  return fileTool(
    {
      nameKh,
      desc,
      use,
      files: { label: spec.label[0], accept: spec.accept, min: 1, max: 1 },
      options: [
        ENCODING,
        str("mimeType", "", [
          "Override the media type (empty = detected from the file's magic bytes).",
          "កំណត់ប្រភេទមេឌៀផ្ទាល់ (ទទេ = រកពី magic bytes នៃឯកសារ)។",
        ]),
        WRAP,
      ],
      samples: [{ file }, { file, options: { encoding: kind === "svg" ? "percent" : "base64", wrap: "css-url", mimeType: "" } }],
      limits: T(
        "Files up to 16 MiB, but browsers handle data URIs above a few MB poorly (and some cap them near 2 MB in the address bar). Percent encoding is only smaller for text.",
        "ឯកសារដល់ 16 MiB ប៉ុន្តែកម្មវិធីរុករកដោះស្រាយ data URI ធំជាងពីរបីមេកាបៃមិនល្អ (ខ្លះកំណត់ប្រហែល 2 MB ក្នុងរបារអាសយដ្ឋាន)។ Percent encoding តូចជាងសម្រាប់តែអត្ថបទ។",
      ),
    },
    (bytes, f, o) => {
      const info = typeInfo(bytes, kind, f.type);
      const given = (o.str("mimeType", "") ?? "").trim();
      if (given && !MIME_RE.test(given))
        fail("BAD_MIME", ['Invalid media type "{mime}": expected type/subtype.', 'ប្រភេទមេឌៀ "{mime}" មិនត្រឹមត្រូវ៖ ត្រូវការ type/subtype។'], {
          mime: given,
        });
      const mime = given || info.mime;
      const base64 = o.choice("encoding", ["base64", "percent"], "base64") === "base64";
      capOutput(bytes.length * (base64 ? 1.4 : 3.1), T("The data URI", "data URI"));
      const uri = buildDataUri(bytes, mime, { base64 });
      const text = applyWrap(uri, o.choice("wrap", ["none", "css-url", "img-tag"], "none"));
      return textOut(text, `${safeFileName(baseName(f.name), "file")}.datauri.txt`, {
        fileName: f.name,
        mimeType: mime,
        inputBytes: bytes.length,
        outputChars: text.length,
        encoding: base64 ? "base64" : "percent",
        ...(info.warning && kind !== "file" ? { warning: info.warning } : {}),
      });
    },
  );
}

function fromDataUri(kind: Kind, nameKh: string, desc: Pair, use: Pair, sample: string): EncTool {
  const spec = KINDS[kind];
  return bigTextTool(
    {
      nameKh,
      desc,
      use,
      options: [
        str("filename", "", ["Name of the downloaded file (empty = decoded.<extension>).", "ឈ្មោះឯកសារទាញយក (ទទេ = decoded.<ផ្នែកបន្ថែម>)។"]),
      ],
      samples: [{ input: sample }, { input: `url("${sample}")`, options: { filename: "extracted" } }],
      limits: T(
        "Decoded size is capped at 16 MiB. The declared media type is compared with the real magic bytes and a warning is shown when they disagree; nothing is rendered or run.",
        "ទំហំបន្ទាប់ពីឌីកូដកំណត់ត្រឹម 16 MiB។ ប្រភេទមេឌៀដែលបានប្រកាសត្រូវបានប្រៀបធៀបជាមួយ magic bytes ពិត ហើយមានការព្រមានពេលមិនត្រូវគ្នា គ្មានអ្វីត្រូវបានបង្ហាញ ឬដំណើរការទេ។",
      ),
    },
    (text, o) => {
      const m = text.match(/data:[^"')\s]*/i);
      const u = parseDataUri(m ? m[0] : text);
      const bytes = dataUriBytes(u);
      if (!bytes)
        return fail("BAD_DATA_URI", ["Invalid data URI: {detail}", "data URI មិនត្រឹមត្រូវ៖ {detail}"], {
          detail: u.issues.find((i) => i.level === "error")?.message ?? "",
        });
      const info = typeInfo(bytes, kind, u.mediaType);
      const declaredOk =
        kind === "file" || !u.hasMediaType || u.mediaType.startsWith(spec.mime.split("/")[0] + "/") || u.mediaType === spec.mime;
      const given = o.str("filename", "") ?? "";
      const filename = given
        ? safeFileName(given.includes(".") ? given : `${given}.${info.ext}`, `decoded.${info.ext}`)
        : `decoded.${info.ext}`;
      const warnings = [
        info.warning,
        declaredOk ? "" : `Declared media type ${u.mediaType} is not ${spec.label[0]}.`,
        ...u.issues.filter((i) => i.level === "warning").map((i) => i.message),
      ].filter(Boolean);
      return binaryOut(bytes, filename, info.mime, {
        fileName: filename,
        outputBytes: bytes.length,
        declaredMediaType: u.mediaType,
        detectedMimeType: info.mime,
        encoding: u.base64 ? "base64" : "percent",
        ...(warnings.length ? { warning: warnings.join(" ") } : {}),
      });
    },
  );
}

const TEXT_MIMES = [
  "text/plain",
  "text/html",
  "text/css",
  "text/csv",
  "application/json",
  "application/xml",
  "image/svg+xml",
  "application/javascript",
  "application/octet-stream",
] as const;

const generator = textTool(
  {
    nameKh: "ឧបករណ៍បង្កើត Data URI",
    desc: T(
      "Builds an RFC 2397 data URI from text with the media type, charset and encoding you choose.",
      "បង្កើត data URI តាម RFC 2397 ពីអត្ថបទ ជាមួយប្រភេទមេឌៀ charset និងការអ៊ិនកូដតាមជម្រើស។",
    ),
    use: T(
      "Use it to inline small text or markup (SVG, CSS, JSON); for binary files choose the file-to-data-URI tools instead.",
      "ប្រើដើម្បីបង្កប់អត្ថបទ ឬ markup តូច (SVG CSS JSON) ចំពោះឯកសារគោលពីរ ប្រើឧបករណ៍ឯកសារទៅ data URI។",
    ),
    options: [
      {
        name: "mimeType",
        type: "text",
        default: "text/plain",
        desc: T(`Media type, for example ${TEXT_MIMES.slice(0, 3).join(", ")}.`, `ប្រភេទមេឌៀ ឧទាហរណ៍ ${TEXT_MIMES.slice(0, 3).join(", ")}។`),
      },
      str("charset", "utf-8", [
        "Charset parameter added to the media type (empty = none). The bytes are always UTF-8.",
        "ប៉ារ៉ាម៉ែត្រ charset បន្ថែមលើប្រភេទមេឌៀ (ទទេ = គ្មាន)។ បៃតែងតែជា UTF-8។",
      ]),
      sel("encoding", ["auto", "base64", "percent"], "auto", [
        "Payload encoding; auto picks the shorter one.",
        "ការអ៊ិនកូដទិន្នន័យ៖ auto ជ្រើសខ្លីជាង។",
      ]),
      WRAP,
    ],
    samples: [
      { input: "Hello, data URI!" },
      {
        input: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#0f0"/></svg>',
        options: { mimeType: "image/svg+xml", charset: "", encoding: "percent", wrap: "css-url" },
      },
    ],
    limits: T(
      "Text input up to 2,000,000 characters. Lone surrogates are replaced by U+FFFD when the text is converted to UTF-8.",
      "អត្ថបទដល់ 2,000,000 តួអក្សរ។ តួ surrogate តែឯងត្រូវបានជំនួសដោយ U+FFFD ពេលបម្លែងជា UTF-8។",
    ),
  },
  (text, o) => {
    const mime = (o.str("mimeType", "text/plain") ?? "text/plain").trim().toLowerCase();
    if (!MIME_RE.test(mime))
      fail("BAD_MIME", ['Invalid media type "{mime}": expected type/subtype.', 'ប្រភេទមេឌៀ "{mime}" មិនត្រឹមត្រូវ៖ ត្រូវការ type/subtype។'], {
        mime,
      });
    const charset = (o.str("charset", "") ?? "").trim();
    if (charset && !/^[A-Za-z0-9._:-]+$/.test(charset))
      fail("BAD_CHARSET", ['Invalid charset "{c}".', 'charset "{c}" មិនត្រឹមត្រូវ។'], { c: charset });
    const bytes = utf8(replaceLoneSurrogates(text));
    const enc = o.choice("encoding", ["auto", "base64", "percent"], "auto");
    const pct = buildDataUri(bytes, mime, { charset, base64: false });
    const b64 = buildDataUri(bytes, mime, { charset, base64: true });
    const uri = enc === "percent" ? pct : enc === "base64" ? b64 : pct.length <= b64.length ? pct : b64;
    const out = applyWrap(uri, o.choice("wrap", ["none", "css-url", "img-tag"], "none"));
    return textOut(out, "data-uri.txt", {
      inputBytes: bytes.length,
      outputChars: out.length,
      encoding: uri === b64 ? "base64" : "percent",
      mimeType: mime,
    });
  },
);

function describe(raw: string) {
  const m = raw.match(/^\s*(?:url\(\s*)?["']?(data:[^"')]*)/i);
  const u = parseDataUri(m ? m[1] : raw);
  const errors = u.issues.filter((i) => i.level === "error");
  let bytes: Uint8Array | null = null;
  try {
    bytes = errors.length ? null : dataUriBytes(u);
  } catch {
    bytes = null;
  }
  return { u, errors, bytes };
}

const parser = bigTextTool(
  {
    nameKh: "ឧបករណ៍វិភាគ Data URI",
    desc: T(
      "Splits a data URI into media type, parameters, encoding and payload and reports size and every malformed piece.",
      "ញែក data URI ជាប្រភេទមេឌៀ ប៉ារ៉ាម៉ែត្រ ការអ៊ិនកូដ និងទិន្នន័យ ហើយរាយការណ៍ទំហំ និងគ្រប់ផ្នែកដែលមិនត្រឹមត្រូវ។",
    ),
    use: T(
      "Use it to understand what a data URI contains; for a strict pass/fail check use the validator, to get the file use data-uri-to-file.",
      "ប្រើដើម្បីយល់ថា data URI មានអ្វី ចំពោះការត្រួតពិនិត្យតឹងរ៉ឹងប្រើ validator ចំពោះការទទួលឯកសារប្រើ data-uri-to-file។",
    ),
    options: [bool("showPayload", false, ["Include the raw payload text in the result.", "បញ្ចូលអត្ថបទទិន្នន័យដើមក្នុងលទ្ធផល។"])],
    samples: [
      { input: "data:text/plain;charset=utf-8;base64,SGVsbG8sIGRhdGEgVVJJIQ==" },
      {
        input: "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%2F%3E",
        options: { showPayload: true },
      },
    ],
    limits: T(
      "Payload up to 24 million characters; decoded size is capped at 16 MiB. The payload is never rendered.",
      "ទិន្នន័យដល់ 24 លានតួអក្សរ ទំហំឌីកូដកំណត់ត្រឹម 16 MiB។ ទិន្នន័យមិនត្រូវបានបង្ហាញទេ។",
    ),
  },
  (text, o) => {
    const { u, bytes } = describe(text);
    const det = bytes ? typeInfo(bytes, "file", u.mediaType) : null;
    const charset = u.params.find(([k]) => k === "charset")?.[1] ?? (u.hasMediaType ? "" : "US-ASCII");
    return {
      valid: !u.issues.some((i) => i.level === "error"),
      mediaType: u.mediaType,
      mediaTypeGiven: u.hasMediaType,
      type: u.type,
      subtype: u.subtype,
      charset,
      base64: u.base64,
      payloadChars: u.data.length,
      decodedBytes: bytes ? bytes.length : null,
      decodedSize: bytes ? formatSize(bytes.length) : null,
      detectedType: det?.typeName || null,
      detectedMimeType: det?.det ? det.mime : null,
      mediaTypeMatchesBytes: det?.det ? det.mime === u.mediaType : null,
      parameters: u.params.map(([name, value]) => ({ name, value })),
      issues: u.issues.map((i) => ({ level: i.level, code: i.code, message: i.message })),
      ...(o.bool("showPayload") ? { payload: u.data.length > 4000 ? `${u.data.slice(0, 4000)}...` : u.data } : {}),
    };
  },
);

const validator = bigTextTool(
  {
    nameKh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ Data URI",
    desc: T(
      "Checks a data URI against RFC 2397: scheme, media type tokens, parameters, ;base64 position, Base64 and percent-encoding validity.",
      "ពិនិត្យ data URI តាម RFC 2397៖ scheme token ប្រភេទមេឌៀ ប៉ារ៉ាម៉ែត្រ ទីតាំង ;base64 និងសុពលភាព Base64 និង percent-encoding។",
    ),
    use: T(
      "Use it to pass or fail a data URI before publishing it (strict by default); the parser describes a URI, this one judges it.",
      "ប្រើដើម្បីជាប់ ឬធ្លាក់ data URI មុនផ្សាយ (តឹងរ៉ឹងតាមលំនាំដើម) parser ពិពណ៌នា ឯនេះវិនិច្ឆ័យ។",
    ),
    options: [
      bool("strict", true, [
        "Treat warnings (raw spaces, missing padding, unknown charset ...) as failures.",
        "ចាត់ទុកការព្រមាន (ចន្លោះ ខ្វះ padding charset មិនស្គាល់ ...) ជាការបរាជ័យ។",
      ]),
    ],
    samples: [{ input: "data:text/plain;base64,SGVsbG8=" }, { input: "data:text/plain;base64,SGVsbG8", options: { strict: false } }],
    limits: T(
      "Validates syntax only: it does not check that the decoded bytes are a valid file of the declared type.",
      "ផ្ទៀងផ្ទាត់តែវាក្យសម្ព័ន្ធ៖ មិនពិនិត្យថាបៃដែលបានឌីកូដជាឯកសារត្រឹមត្រូវតាមប្រភេទដែលបានប្រកាសទេ។",
    ),
  },
  (text, o) => {
    const { u, bytes } = describe(text);
    const strict = o.bool("strict", true);
    const errors = u.issues.filter((i) => i.level === "error");
    const warnings = u.issues.filter((i) => i.level === "warning");
    return {
      valid: errors.length === 0 && (!strict || warnings.length === 0),
      structurallyValid: errors.length === 0,
      strict,
      errorCount: errors.length,
      warningCount: warnings.length,
      mediaType: u.mediaType,
      base64: u.base64,
      decodedBytes: bytes ? bytes.length : null,
      issues: u.issues.map((i) => ({ level: i.level, code: i.code, message: i.message })),
    };
  },
);

export const DATA_URI_TOOLS: Record<string, EncTool> = {
  "file-to-data-uri": toDataUri(
    "file",
    "ឯកសារទៅ Data URI",
    T(
      "Turns any file into a data: URI with the media type detected from its bytes.",
      "បម្លែងឯកសារណាមួយជា data: URI ជាមួយប្រភេទមេឌៀដែលរកឃើញពីបៃរបស់វា។",
    ),
    T(
      "Use it for any file type; the image variant adds an image check, the generator handles pasted text.",
      "ប្រើសម្រាប់ប្រភេទឯកសារណាក៏បាន ឧបករណ៍រូបភាពបន្ថែមការពិនិត្យរូបភាព generator ដោះស្រាយអត្ថបទបិទភ្ជាប់។",
    ),
    { name: "hello.txt", type: "text/plain", base64: SAMPLE.txt },
  ),
  "image-to-data-uri": toDataUri(
    "image",
    "រូបភាពទៅ Data URI",
    T(
      "Turns an image into a data: URI (Base64 or percent-encoded) ready for CSS or HTML, and warns when it is not an image.",
      "បម្លែងរូបភាពជា data: URI (Base64 ឬ percent-encoded) ត្រៀមសម្រាប់ CSS ឬ HTML ហើយព្រមានពេលមិនមែនរូបភាព។",
    ),
    T(
      "Use it to inline icons and tiny pictures; choose percent encoding for SVG to keep it smaller.",
      "ប្រើដើម្បីបង្កប់អាយខុន និងរូបភាពតូច ជ្រើស percent encoding សម្រាប់ SVG ដើម្បីតូចជាង។",
    ),
    { name: "pixel.png", type: "image/png", base64: SAMPLE.png },
  ),
  "data-uri-to-file": fromDataUri(
    "file",
    "Data URI ទៅឯកសារ",
    T(
      "Decodes a data: URI (also inside url(...)) to a downloadable file with the correct extension.",
      "ឌីកូដ data: URI (ក៏នៅក្នុង url(...) ផង) ជាឯកសារទាញយកបានជាមួយផ្នែកបន្ថែមត្រឹមត្រូវ។",
    ),
    T(
      "Use it for any data URI; the image variant warns when the payload is not a picture.",
      "ប្រើសម្រាប់ data URI ណាក៏បាន ឧបករណ៍រូបភាពព្រមានពេលទិន្នន័យមិនមែនរូបភាព។",
    ),
    `data:text/plain;base64,${SAMPLE.txt}`,
  ),
  "data-uri-to-image": fromDataUri(
    "image",
    "Data URI ទៅរូបភាព",
    T(
      "Decodes a data: URI into an image file and compares the declared media type with the real image signature.",
      "ឌីកូដ data: URI ជាឯកសាររូបភាព ហើយប្រៀបធៀបប្រភេទមេឌៀដែលបានប្រកាសជាមួយ signature រូបភាពពិត។",
    ),
    T(
      "Use it to save the picture behind an <img src=data:...> or CSS background value.",
      "ប្រើដើម្បីរក្សាទុករូបភាពនៅពីក្រោម <img src=data:...> ឬតម្លៃ background របស់ CSS។",
    ),
    `data:image/png;base64,${SAMPLE.png}`,
  ),
  "data-uri-generator": generator,
  "data-uri-parser": parser,
  "data-uri-validator": validator,
};
