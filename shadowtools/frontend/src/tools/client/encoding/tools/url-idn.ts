/* Internationalized domain names (IDN) and raw Punycode tools. */
import { ERR, fail } from "../core/errors";
import { bool, sel, textOut, textTool, type EncTool } from "../core/spec";
import { assertWellFormed, clip, modeOpt, wellFormedCodePoints } from "./enc-common";
import { cpsToString, punycodeDecode, punycodeEncode } from "./punycode";

const stats = (input: string, out: string): Record<string, unknown> => ({ inputChars: input.length, outputChars: out.length });

// ---- IDN & Punycode ----------------------------------------------------------------------------------------------------------------
const DOT = /[.\u3002\uff0e\uff61]/;
const MAX_DOMAIN_CHARS = 5000;
const SCRIPTS = ["Latin", "Cyrillic", "Greek", "Han", "Arabic", "Hebrew", "Hiragana", "Katakana", "Hangul", "Thai", "Khmer", "Devanagari"];

function scriptsOf(label: string): string[] {
  return SCRIPTS.filter((s) => new RegExp(`\\p{Script=${s}}`, "u").test(label));
}

const labelFail = (label: string, detail: string): never =>
  fail("BAD_LABEL", ['Invalid domain label "{label}": {detail}.', 'ស្លាកដូមេនមិនត្រឹមត្រូវ "{label}"៖ {detail}។'], {
    label: clip(label, 40),
    detail,
  });

function toAsciiLabel(label: string, mapped: boolean): string {
  let l = label.normalize("NFC");
  if (mapped) l = l.toLowerCase().normalize("NFC");
  if (!/[^\x00-\x7f]/.test(l)) return l;
  if (/^xn--/i.test(l)) labelFail(label, "a label with non-ASCII characters cannot start with xn--");
  return "xn--" + punycodeEncode(wellFormedCodePoints(l));
}

function toUnicodeLabel(label: string): string {
  if (!/^xn--/i.test(label)) return label;
  const body = label.slice(4);
  if (!body) return labelFail(label, "nothing after xn--");
  if (/[^\x00-\x7f]/.test(body)) labelFail(label, "a Punycode label must be ASCII");
  const cps = punycodeDecode(body);
  if (!cps.some((c) => c > 127)) labelFail(label, "the label decodes to ASCII only, so it should not use xn--");
  return cpsToString(cps);
}

function platformHost(domain: string): string | null {
  if (typeof URL === "undefined") return null;
  try {
    return new URL("http://" + domain + "/").hostname;
  } catch {
    return null;
  }
}

const idnTool = textTool(
  {
    nameKh: "Internationalized Domain Name អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Converts internationalized domain names between Unicode (münchen.de) and their ASCII xn-- form, label by label, with length checks and a mixed-script warning.",
      "បំប្លែងឈ្មោះដូមេនអន្តរជាតិរវាង Unicode (münchen.de) និងទម្រង់ ASCII xn-- ម្តងមួយស្លាក ជាមួយការពិនិត្យប្រវែង និងការព្រមានអំពីអក្សរលាយគ្នា។",
    ],
    use: [
      "Use it for whole domain names and URLs hosts. For a bare Punycode string without domain rules use the Punycode tool.",
      "ប្រើសម្រាប់ឈ្មោះដូមេនទាំងមូល និងម៉ាស៊ីន URL។ សម្រាប់ខ្សែ Punycode ទទេដោយគ្មានច្បាប់ដូមេន សូមប្រើឧបករណ៍ Punycode។",
    ],
    options: [
      modeOpt,
      sel("mapping", ["uts46", "basic"], "uts46", [
        "uts46 asks the browser URL engine for the full UTS 46 mapping (case folding, width folding, ideographic dots); basic only lower-cases, normalises to NFC and applies Punycode.",
        "uts46 សុំម៉ាស៊ីន URL របស់កម្មវិធីរុករកសម្រាប់ការផ្គូផ្គង UTS 46 ពេញលេញ; basic គ្រាន់តែប្តូរជាអក្សរតូច NFC និង Punycode។",
      ]),
    ],
    samples: [{ input: "münchen.de" }, { input: "xn--bcher-kva.example.xn--p1ai", options: { mode: "decode" } }],
    limits: [
      "Punycode is implemented here (RFC 3492); the full UTS 46 mapping and the validity checks of IDNA2008 are only available through the browser URL engine in uts46 mode, so results may differ slightly between browsers.",
      "Punycode ត្រូវបានអនុវត្តនៅទីនេះ (RFC 3492); ការផ្គូផ្គង UTS 46 ពេញលេញ និងការត្រួតពិនិត្យ IDNA2008 មានតែតាមម៉ាស៊ីន URL របស់កម្មវិធីរុករកក្នុងរបៀប uts46 ដូច្នេះលទ្ធផលអាចខុសគ្នាបន្តិចរវាងកម្មវិធីរុករក។",
    ],
  },
  (text, o) => {
    const domain = text.trim();
    if (domain.length > MAX_DOMAIN_CHARS) fail("INPUT_TOO_LARGE", ERR.tooLarge, { limit: `${MAX_DOMAIN_CHARS} characters` });
    assertWellFormed(domain);
    const labels = domain.split(DOT);
    const warnings: string[] = [];
    if (o.choice("mode", ["encode", "decode"], "encode") === "decode") {
      const uni = labels.map(toUnicodeLabel);
      const out = uni.join(".");
      const mixed = uni.filter((l) => scriptsOf(l).length > 1);
      if (mixed.length) warnings.push(`mixed scripts in: ${mixed.join(", ")}`);
      return textOut(out, "domain.txt", {
        labels: labels.length,
        idnLabels: labels.filter((l) => /^xn--/i.test(l)).length,
        warnings: warnings.join("; "),
      });
    }
    const uts = o.choice("mapping", ["uts46", "basic"], "uts46") === "uts46";
    const host = uts ? platformHost(domain) : null;
    if (uts && host === null) warnings.push("the browser URL engine rejected the name or is unavailable, the basic mapping was used");
    const out = host ?? labels.map((l) => toAsciiLabel(l, true)).join(".");
    for (const l of out.split(".")) if (l.length > 63) warnings.push(`label "${clip(l, 20)}" is ${l.length} characters (limit 63)`);
    if (out.length > 253) warnings.push(`domain is ${out.length} characters (limit 253)`);
    const mixed = labels.filter((l) => scriptsOf(l).length > 1);
    if (mixed.length) warnings.push(`mixed scripts in: ${mixed.join(", ")} (possible look-alike domain)`);
    return textOut(out, "domain.txt", {
      labels: out.split(".").length,
      engine: host !== null ? "uts46" : "basic",
      warnings: warnings.join("; "),
    });
  },
);

const punycodeTool = textTool(
  {
    nameKh: "Punycode អ៊ិនកូដ / ឌីកូដ",
    desc: [
      "Raw RFC 3492 Punycode: turns Unicode text into the ASCII Bootstring form (münchen to mnchen-3ya) and back, optionally label by label with the xn-- prefix.",
      "Punycode RFC 3492 ដើម៖ បំប្លែងអត្ថបទ Unicode ទៅទម្រង់ ASCII Bootstring (münchen ទៅ mnchen-3ya) និងត្រឡប់វិញ ជាជម្រើសម្តងមួយស្លាកជាមួយបុព្វបទ xn--។",
    ],
    use: [
      "Use it when you need the exact RFC 3492 algorithm on any text, for example to learn or test. For real domain names with mapping and length checks use the IDN tool.",
      "ប្រើពេលត្រូវការក្បួនដោះស្រាយ RFC 3492 ពិតប្រាកដលើអត្ថបទណាមួយ ឧទាហរណ៍ដើម្បីរៀន ឬសាកល្បង។ សម្រាប់ឈ្មោះដូមេនពិតប្រាកដជាមួយការផ្គូផ្គង និងពិនិត្យប្រវែង សូមប្រើឧបករណ៍ IDN។",
    ],
    options: [
      modeOpt,
      bool("labels", false, [
        "Treat the input as a domain: split at dots and add or remove xn-- on each non-ASCII label.",
        "ចាត់ទុកទិន្នន័យជាដូមេន៖ បំបែកនៅចំណុច ហើយបន្ថែម ឬលុប xn-- លើស្លាកដែលមិនមែន ASCII នីមួយៗ។",
      ]),
    ],
    samples: [{ input: "münchen" }, { input: "xn--bcher-kva.xn--mnchen-3ya.de", options: { mode: "decode", labels: true } }],
    limits: [
      "No case mapping or domain validation (use the IDN tool for that). Input is capped at 100,000 characters.",
      "គ្មានការផ្គូផ្គងអក្សរធំតូច ឬការផ្ទៀងផ្ទាត់ដូមេនទេ (ប្រើឧបករណ៍ IDN សម្រាប់នោះ)។ ទិន្នន័យកំណត់ត្រឹម 100,000 តួអក្សរ។",
    ],
  },
  (text, o) => {
    const labels = o.bool("labels", false);
    const decode = o.choice("mode", ["encode", "decode"], "encode") === "decode";
    const one = (s: string): string => {
      if (decode) return labels && !/^xn--/i.test(s) ? s : cpsToString(punycodeDecode(labels ? s.slice(4) : s));
      const cps = wellFormedCodePoints(s);
      return labels ? (cps.some((c) => c > 127) ? "xn--" + punycodeEncode(cps) : s) : punycodeEncode(cps);
    };
    const out = labels ? text.split(DOT).map(one).join(".") : one(text);
    return textOut(out, "punycode.txt", stats(text, out));
  },
);

export const IDN_TOOLS: Record<string, EncTool> = {
  "internationalized-domain-name-encoder-decoder": idnTool,
  "punycode-encoder-decoder": punycodeTool,
};
