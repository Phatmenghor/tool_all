/* URL Tools: encoding module. Two tools; the other nine encoders of the group are the Encoding family tools, linked from the manifest.
 * Percent and Punycode logic comes from the Encoding family engines (../../encoding/tools). */
import { ClientToolError } from "../../shared/report";
import {
  CHARSETS,
  ECMA_MARKS,
  ECMA_URI_RESERVED,
  UNRESERVED,
  percentDecode,
  percentEncode,
  setOf,
  type Charset,
} from "../../encoding/tools/percent";
import { toAsciiHost, toUnicodeHost } from "../core/info";
import { ALLOWED } from "../core/rfc3986";
import { readLines } from "../core/url-common";
import { out, type UrlTool } from "../core/spec";
import { bo, limit, mk, se } from "../core/kit";

const SCOPES: Record<string, ReadonlySet<number>> = {
  component: setOf(UNRESERVED),
  uri: setOf(UNRESERVED + ":/?#[]@!$&'()*+,;="),
  path: new Set([...ALLOWED.path]),
  query: new Set([...ALLOWED.query]),
  form: setOf("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789*-._"),
  ecma: new Set([...setOf(UNRESERVED + ECMA_MARKS)]),
  "ecma-uri": new Set([...setOf(UNRESERVED + ECMA_MARKS + ECMA_URI_RESERVED)]),
};
const SCOPE_NAMES = ["component", "uri", "path", "query", "form"] as const;

const errText = (e: unknown): string => (e instanceof ClientToolError || e instanceof Error ? e.message : String(e));

export const encodingTools: Record<string, UrlTool> = {
  "internationalized-domain-name-converter": mk({
    kh: "កម្មវិធីបំប្លែងឈ្មោះដែនអន្តរជាតិ (IDN)",
    ov: [
      "Converts internationalized domain names between Unicode (bücher.example) and ASCII Punycode (xn--bcher-kva.example), one name or URL per line, with label length checks.",
      "បំប្លែងឈ្មោះដែនអន្តរជាតិរវាង Unicode (bücher.example) និង Punycode ASCII (xn--bcher-kva.example) មួយឈ្មោះ ឬ URL ក្នុងមួយបន្ទាត់ ព្រមទាំងពិនិត្យប្រវែងស្លាក។",
    ],
    use: [
      "Use it before putting a non-Latin domain in DNS, a certificate request, a redirect rule or a log search. When the line is a full URL only its host is converted.",
      "ប្រើមុនដាក់ដែនមិនមែនឡាតាំងក្នុង DNS សំណើវិញ្ញាបនប័ត្រ ច្បាប់បញ្ជូនបន្ត ឬការស្វែងរកកំណត់ហេតុ។ បើបន្ទាត់ជា URL ពេញលេញ មានតែម៉ាស៊ីនទេដែលត្រូវបំប្លែង។",
    ],
    lim: limit(
      "Uses RFC 3492 Punycode with lower-casing and NFC; it is not the full UTS 46 mapping or the IDNA2008 validity rules, so a name that browsers reject may still convert here. Labels longer than 63 bytes and names longer than 253 are reported as warnings.",
      "ប្រើ Punycode RFC 3492 ជាមួយអក្សរតូច និង NFC មិនមែនការផ្គូផ្គង UTS 46 ពេញលេញ ឬច្បាប់ IDNA2008 ទេ ដូច្នេះឈ្មោះដែលកម្មវិធីរុករកបដិសេធអាចនៅតែបំប្លែងបានទីនេះ។ ស្លាកវែងជាង ៦៣ បៃ និងឈ្មោះវែងជាង ២៥៣ ត្រូវបានរាយការណ៍ជាការព្រមាន។",
      { bulk: true, local: true },
    ),
    opts: [
      se(
        "mode",
        ["auto", "toAscii", "toUnicode"],
        "auto",
        "auto converts Unicode names to ASCII and xn-- names to Unicode; or force one direction.",
        "auto បំប្លែងឈ្មោះ Unicode ទៅ ASCII និងឈ្មោះ xn-- ទៅ Unicode ឬបង្ខំទិសដៅមួយ។",
      ),
    ],
    s: [
      { input: "münchen.de\nbücher.example\nxn--p1ai.xn--80aswg" },
      { input: "https://пример.рф/path?q=1\nhttps://xn--e1afmkfd.xn--p1ai/", mode: "toAscii" },
    ],
    rel: ["punycode-encoder-decoder", "url-domain-extractor", "url-hostname-validator"],
    refs: ["rfc3492", "rfc5890", "unicode-uts46"],
    run: (o, text) => {
      const mode = o.choice("mode", ["auto", "toAscii", "toUnicode"], "auto");
      const lines = readLines(text);
      const warnings: string[] = [];
      const result = lines.map((line, i) => {
        const wasUrl = /^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(line);
        const hostOf = wasUrl ? /^([A-Za-z][A-Za-z0-9+.-]*:\/\/(?:[^/?#@]*@)?)(\[[^\]]*\]|[^/?#:]*)(.*)$/s.exec(line) : null;
        const host = hostOf ? hostOf[2] : line.trim();
        try {
          const ascii = /^[\x00-\x7f]*$/.test(host);
          const conv =
            mode === "toAscii" || (mode === "auto" && !ascii)
              ? toAsciiHost(host)
              : mode === "toUnicode" || (mode === "auto" && ascii)
                ? toUnicodeHost(host)
                : host;
          for (const l of conv.split(".")) if (l.length > 63) warnings.push(`line ${i + 1}: label > 63`);
          if (conv.length > 253) warnings.push(`line ${i + 1}: name > 253`);
          return hostOf ? `${hostOf[1]}${conv}${hostOf[3]}` : conv;
        } catch (e) {
          warnings.push(`line ${i + 1}: ${errText(e)}`);
          return line;
        }
      });
      return out(result.join("\n"), "domains.txt", { lines: lines.length, warnings: warnings.length, firstWarning: warnings[0] ?? "" });
    },
  }),
  "bulk-url-encoder-decoder": mk({
    kh: "កម្មវិធីអ៊ិនកូដ / ឌីកូដ URL ជាបណ្តុំ",
    ov: [
      "Percent-encodes or decodes a whole list of URLs or values, one per line, with a choice of character set (component, whole URI, path, query or form) and UTF-8 or legacy charsets.",
      "Percent-encode ឬឌីកូដបញ្ជី URL ឬតម្លៃទាំងមូល មួយក្នុងមួយបន្ទាត់ ជាមួយជម្រើសសំណុំតួអក្សរ (component, URI ទាំងមូល, path, query ឬ form) និង UTF-8 ឬ charset ចាស់។",
    ],
    use: [
      "Use it to clean exported link lists, prepare query values in bulk, or decode a log full of %XX sequences. Turn on keep-escapes to avoid double encoding.",
      "ប្រើដើម្បីសម្អាតបញ្ជីតំណដែលបាននាំចេញ រៀបចំតម្លៃ query ជាបណ្តុំ ឬឌីកូដកំណត់ហេតុពេញដោយ %XX។ បើក keep-escapes ដើម្បីជៀសវាងការអ៊ិនកូដពីរដង។",
    ],
    lim: limit(
      "The scope decides which characters stay literal; encoding a whole URL with the component scope also encodes its : and / and breaks it, which is intended. Malformed escapes stay literal when decoding and are counted, not repaired. Encoding is not encryption.",
      "ដែនកំណត់ (scope) កំណត់ថាតួអក្សរណាមិនត្រូវ encode ការអ៊ិនកូដ URL ទាំងមូលដោយ component នឹង encode : និង / ផងដែរ ហើយធ្វើឲ្យ URL ខូច ដែលជារឿងដែលរំពឹងទុក។ escape ខុសទម្រង់នៅដដែលពេលឌីកូដ ហើយត្រូវបានរាប់ មិនត្រូវបានជួសជុលទេ។ ការអ៊ិនកូដមិនមែនការដាក់លេខកូដសម្ងាត់ទេ។",
      { bulk: true, local: true },
    ),
    opts: [
      se("mode", ["encode", "decode"], "encode", "Direction of the conversion.", "ទិសដៅនៃការបំប្លែង។"),
      se(
        "scope",
        SCOPE_NAMES,
        "component",
        "Characters that stay literal when encoding: component (unreserved only), uri (reserved kept), path, query or form (space becomes +).",
        "តួអក្សរដែលនៅដដែលពេលអ៊ិនកូដ៖ component (មានតែ unreserved), uri (រក្សា reserved), path, query ឬ form (ចន្លោះក្លាយជា +)។",
      ),
      se("charset", CHARSETS, "utf-8", "Character set used for the bytes of each character.", "សំណុំតួអក្សរសម្រាប់បៃនៃតួអក្សរនីមួយៗ។"),
      bo(
        "keepEscapes",
        false,
        "Encode only: leave existing %XX escapes alone (prevents double encoding).",
        "អ៊ិនកូដតែប៉ុណ្ណោះ៖ ទុក %XX ដែលមានស្រាប់ឲ្យនៅដដែល (ការពារការអ៊ិនកូដពីរដង)។",
      ),
      bo("lowerHex", false, "Encode only: write hex digits in lower case (%c3%a9).", "អ៊ិនកូដតែប៉ុណ្ណោះ៖ សរសេរខ្ទង់ hex ជាអក្សរតូច (%c3%a9)។"),
      bo("plusAsSpace", false, "Decode only: read + as a space.", "ឌីកូដតែប៉ុណ្ណោះ៖ អាន + ជាចន្លោះ។"),
    ],
    s: [
      { input: "https://example.com/a b?q=café&x=1+1", mode: "encode", scope: "uri" },
      { input: "caf%C3%A9%20%E2%82%AC\nbad%ZZ%20x\nname+with+plus", mode: "decode", plusAsSpace: true },
    ],
    rel: ["url-encoder-decoder", "percent-encoder-decoder", "url-double-encoding-detector", "url-encoding-validator"],
    refs: ["rfc3986", "whatwg-url", "mdn-encodeuricomponent"],
    run: (o, text) => {
      const lines = readLines(text, false);
      const decode = o.choice("mode", ["encode", "decode"], "encode") === "decode";
      const charset = o.choice("charset", CHARSETS, "utf-8") as Charset;
      const scope = o.choice("scope", SCOPE_NAMES, "component");
      let escapes = 0;
      let issues = 0;
      const rows = lines.map((line) => {
        if (decode) {
          const r = percentDecode(line, { charset, plus: o.bool("plusAsSpace", false) });
          escapes += r.escapes;
          issues += r.issues.length;
          return r.text;
        }
        const keep = SCOPES[scope];
        const r = percentEncode(line, keep, {
          charset,
          lower: o.bool("lowerHex", false),
          plus: scope === "form",
          keepEscapes: o.bool("keepEscapes", false),
        });
        escapes += r.escapes;
        return r.text;
      });
      return out(rows.join("\n"), "urls.txt", { lines: lines.length, escapes, issues });
    },
  }),
};
