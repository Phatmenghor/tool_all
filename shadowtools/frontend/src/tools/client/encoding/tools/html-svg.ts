/* SVG to data URI and data URI to SVG tools (text only, never rendered). */
import { ERR, fail } from "../core/errors";
import { bool, sel, textOut, textTool, type EncTool } from "../core/spec";
import { toHex, utf8 } from "../core/bytes";
import { decodeBase, encodeBase } from "../core/base-codecs";
import { clip } from "./enc-common";
import { ALNUM, percentDecode, percentEncode, setOf } from "./percent";

// ---- SVG <-> data URI ------------------------------------------------------------------------------------------------------
export interface SvgScan {
  scripts: number;
  eventHandlers: string[];
  externalRefs: string[];
  foreignObject: boolean;
  doctype: boolean;
  javascriptUrls: number;
}

/** Linear scan for risky SVG features (never executes or renders anything). */
export function scanSvg(svg: string): SvgScan {
  const handlers = new Set<string>();
  for (const m of svg.matchAll(/[\s"'/]on([a-z]{3,20})\s*=/gi)) handlers.add(`on${m[1].toLowerCase()}`);
  const refs = new Set<string>();
  for (const m of svg.matchAll(/(?:href|src)\s*=\s*["']\s*([^"'#\s][^"']{0,300})["']/gi)) {
    if (!/^data:/i.test(m[1])) refs.add(clip(m[1], 80));
    if (refs.size >= 20) break;
  }
  for (const m of svg.matchAll(/url\(\s*["']?\s*((?:https?:)?\/\/[^"')\s]{1,300})/gi)) refs.add(clip(m[1], 80));
  for (const m of svg.matchAll(/@import\s+(?:url\()?\s*["']?([^"')\s;]{1,300})/gi)) refs.add(clip(m[1], 80));
  return {
    scripts: (svg.match(/<script[\s>/]/gi) ?? []).length,
    eventHandlers: [...handlers].slice(0, 30),
    externalRefs: [...refs].slice(0, 20),
    foreignObject: /<foreignObject[\s>/]/i.test(svg),
    doctype: /<!DOCTYPE|<!ENTITY/i.test(svg),
    javascriptUrls: (svg.match(/javascript\s*:/gi) ?? []).length,
  };
}

function scanWarnings(s: SvgScan): string[] {
  const w: string[] = [];
  if (s.scripts) w.push(`${s.scripts} <script> element(s)`);
  if (s.eventHandlers.length) w.push(`event handlers: ${s.eventHandlers.join(", ")}`);
  if (s.externalRefs.length) w.push(`external references: ${s.externalRefs.join(", ")}`);
  if (s.foreignObject) w.push("<foreignObject> can embed HTML");
  if (s.doctype) w.push("DOCTYPE or ENTITY declarations");
  if (s.javascriptUrls) w.push(`${s.javascriptUrls} javascript: URL(s)`);
  return w;
}

/** Skips whitespace, XML declaration, comments and DOCTYPE before the root element; returns its index or -1. */
function svgRootIndex(src: string): number {
  let i = 0;
  const n = src.length;
  for (;;) {
    while (i < n && /\s/.test(src[i])) i++;
    if (src.startsWith("<?", i)) {
      const e = src.indexOf("?>", i + 2);
      if (e < 0) return -1;
      i = e + 2;
    } else if (src.startsWith("<!--", i)) {
      const e = src.indexOf("-->", i + 4);
      if (e < 0) return -1;
      i = e + 3;
    } else if (src.startsWith("<!DOCTYPE", i)) {
      const b = src.indexOf("[", i);
      const g = src.indexOf(">", i);
      if (g < 0) return -1;
      if (b >= 0 && b < g) {
        const e = src.indexOf("]>", b);
        if (e < 0) return -1;
        i = e + 2;
      } else i = g + 1;
    } else break;
  }
  return /^<svg[\s>/]/.test(src.slice(i, i + 6)) ? i : -1;
}

function removeComments(s: string): string {
  const out: string[] = [];
  let i = 0;
  for (;;) {
    const a = s.indexOf("<!--", i);
    if (a < 0) break;
    const b = s.indexOf("-->", a + 4);
    if (b < 0) break;
    out.push(s.slice(i, a));
    i = b + 3;
  }
  out.push(s.slice(i));
  return out.join("");
}

/** Rewrites "..." attribute values to '...' (and back) when the value does not contain the target quote. */
function swapAttrQuotes(svg: string, from: string, to: string): string {
  const out: string[] = [];
  let i = 0;
  while (i < svg.length) {
    if (svg.startsWith("<![CDATA[", i)) {
      const e = svg.indexOf("]]>", i);
      const end = e < 0 ? svg.length : e + 3;
      out.push(svg.slice(i, end));
      i = end;
    } else if (svg[i] === "<") {
      let j = i + 1;
      out.push("<");
      while (j < svg.length && svg[j] !== ">") {
        if (svg[j] === from) {
          const e = svg.indexOf(from, j + 1);
          const v = e < 0 ? "" : svg.slice(j + 1, e);
          if (e >= 0 && !v.includes(to) && !v.includes(">")) {
            out.push(to + v + to);
            j = e + 1;
            continue;
          }
        }
        out.push(svg[j]);
        j++;
      }
      i = j;
    } else {
      out.push(svg[i]);
      i++;
    }
  }
  return out.join("");
}

function optimizeSvg(body: string, quote: "double" | "single", swap: boolean): string {
  let s = removeComments(body);
  if (!/xml:space\s*=\s*["']preserve/.test(s) && !/<pre[\s>]/.test(s)) {
    s = s.replace(/\s+/g, " ");
    if (!s.includes("<text")) s = s.replace(/> </g, "><");
  }
  s = s.trim();
  return swap ? (quote === "double" ? swapAttrQuotes(s, '"', "'") : swapAttrQuotes(s, "'", '"')) : s;
}

function ensureXmlns(svg: string): string {
  const end = svg.indexOf(">");
  const tag = end < 0 ? svg : svg.slice(0, end);
  return /\sxmlns\s*=/.test(tag) ? svg : svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
}

const COMPACT_KEEP = (q: string): ReadonlySet<number> => {
  const keep = new Set<number>();
  for (let c = 32; c < 127; c++) if (!'%#<>{}|\\^`"'.includes(String.fromCharCode(c))) keep.add(c);
  keep.add(q === "double" ? 39 : 34);
  return keep;
};

const svgToUriTool = textTool(
  {
    nameKh: "SVG ទៅ Data URI",
    desc: [
      "Turns SVG markup into a data:image/svg+xml URI, either minimally percent-encoded and optimised for CSS and HTML, strictly encoded, or Base64, and warns about scripts and external references.",
      "បំប្លែង SVG markup ទៅជា data:image/svg+xml URI ដោយអ៊ិនកូដភាគរយតិចបំផុត និងបង្កើនប្រសិទ្ធភាពសម្រាប់ CSS និង HTML អ៊ិនកូដតឹងរ៉ឹង ឬ Base64 ហើយព្រមានអំពី script និងការយោងខាងក្រៅ។",
    ],
    use: [
      "Use it to inline an icon in CSS or an img tag. To get the SVG back from a data URI use Data URI to SVG; for other files use the file Base64 tools.",
      "ប្រើដើម្បីដាក់រូបតំណាងក្នុង CSS ឬ tag img។ ដើម្បីទទួល SVG ត្រឡប់ពី data URI ប្រើ Data URI to SVG; សម្រាប់ឯកសារផ្សេង ប្រើឧបករណ៍ Base64 ឯកសារ។",
    ],
    options: [
      sel("encoding", ["percent-compact", "percent-strict", "base64"], "percent-compact", [
        "percent-compact escapes only what breaks a quoted URL (% # < > { } and the quote), percent-strict escapes everything but unreserved characters, base64 is opaque but needs no escaping.",
        "percent-compact escape តែអ្វីដែលបំបែក URL ក្នុងសញ្ញាអញ្ញប្រកាស (% # < > { } និងសញ្ញាអញ្ញប្រកាស) percent-strict escape គ្រប់យ៉ាងលើកលែងតួ unreserved base64 មើលមិនយល់ប៉ុន្តែមិនត្រូវការ escape។",
      ]),
      sel("output", ["uri", "css", "img"], "uri", [
        'Result shape: the bare data URI, a CSS url("...") value or an <img> tag.',
        'ទម្រង់លទ្ធផល៖ data URI ទទេ តម្លៃ CSS url("...") ឬ tag <img>។',
      ]),
      sel("quote", ["double", "single"], "double", [
        "Quote character that will wrap the URI; attribute quotes inside the SVG are switched to the other kind to avoid escaping.",
        "សញ្ញាអញ្ញប្រកាសដែលនឹងរុំ URI; សញ្ញាអញ្ញប្រកាស attribute ក្នុង SVG ត្រូវបានប្តូរទៅប្រភេទផ្សេងដើម្បីជៀសវាងការ escape។",
      ]),
      bool("optimize", true, [
        "Remove the XML prolog and comments, collapse whitespace and swap attribute quotes.",
        "លុប prolog XML និងមតិយោបល់ បង្រួមចន្លោះ និងប្តូរសញ្ញាអញ្ញប្រកាស attribute។",
      ]),
      bool("addXmlns", true, [
        'Add xmlns="http://www.w3.org/2000/svg" to the root element when it is missing (required for an image).',
        'បន្ថែម xmlns="http://www.w3.org/2000/svg" ទៅធាតុ root ពេលខ្វះ (ចាំបាច់សម្រាប់រូបភាព)។',
      ]),
    ],
    samples: [
      {
        input:
          '<?xml version="1.0"?>\n<!-- icon -->\n<svg width="24" height="24" viewBox="0 0 24 24">\n  <path d="M12 2l3 7h7l-5.5 4.5L18 21l-6-4-6 4 1.5-7.5L2 9h7z" fill="#f5b301"/>\n</svg>',
      },
      {
        input: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="red"/></svg>',
        options: { encoding: "base64", output: "css" },
      },
    ],
    limits: [
      "Validation is structural only (a root <svg> element), not a full XML parse. The SVG is never rendered; scripts are reported, not removed.",
      "ការផ្ទៀងផ្ទាត់ជារចនាសម្ព័ន្ធប៉ុណ្ណោះ (ធាតុ root <svg>) មិនមែនការវិភាគ XML ពេញលេញទេ។ SVG មិនត្រូវបានបង្ហាញទេ; script ត្រូវបានរាយការណ៍ មិនត្រូវបានលុបទេ។",
    ],
  },
  (text, o) => {
    const src = text.replace(/^\uFEFF/, "");
    const root = svgRootIndex(src);
    if (root < 0)
      fail("NOT_SVG", [
        "The input does not look like SVG: it must start with an <svg> element (an XML prolog and comments are allowed before it).",
        "ទិន្នន័យមិនមើលទៅដូច SVG ទេ៖ វាត្រូវចាប់ផ្តើមដោយធាតុ <svg> (prolog XML និងមតិយោបល់អនុញ្ញាតមុនវា)។",
      ]);
    if (!/<\/svg\s*>\s*$/.test(src.trimEnd().slice(-20)) && !/\/>\s*$/.test(src.trimEnd()))
      fail("NOT_SVG", ["The <svg> element is not closed.", "ធាតុ <svg> មិនត្រូវបានបិទទេ។"]);
    let svg = src.slice(root);
    const quote = o.choice("quote", ["double", "single"], "double");
    const enc = o.choice("encoding", ["percent-compact", "percent-strict", "base64"], "percent-compact");
    if (o.bool("addXmlns", true)) svg = ensureXmlns(svg);
    if (o.bool("optimize", true)) svg = optimizeSvg(svg, quote, enc === "percent-compact");
    let body: string;
    let head = "data:image/svg+xml";
    if (enc === "base64") {
      head += ";base64,";
      body = encodeBase("base64", utf8(svg));
    } else {
      head += ",";
      body = percentEncode(svg, enc === "percent-strict" ? setOf(ALNUM + "-._~") : COMPACT_KEEP(quote)).text;
      if (enc === "percent-compact") body = body.replace(/\s/g, (c) => (c === " " ? " " : `%${toHex(utf8(c)).toUpperCase()}`));
    }
    const uri = head + body;
    const q = quote === "double" ? '"' : "'";
    const out =
      o.choice("output", ["uri", "css", "img"], "uri") === "css"
        ? `url(${q}${uri}${q})`
        : o.choice("output", ["uri", "css", "img"], "uri") === "img"
          ? `<img src=${q}${uri}${q} alt=${q === '"' ? "''" : '""'}>`
          : uri;
    const warnings = scanWarnings(scanSvg(svg));
    return textOut(out, "svg-data-uri.txt", {
      inputBytes: utf8(text).length,
      svgBytes: utf8(svg).length,
      outputChars: out.length,
      warnings: warnings.join("; "),
    });
  },
);

const SVG_CHARSETS = ["utf-8", "utf8", "us-ascii", "ascii", "iso-8859-1", "windows-1252", "utf-16le", "utf-16be", "utf-16"];

const dataUriToSvgTool = textTool(
  {
    nameKh: "Data URI ទៅ SVG",
    desc: [
      'Extracts the SVG markup from a data:image/svg+xml URI (Base64, percent-encoded or raw, optionally inside url(...), src="..."), decodes the charset and reports scripts, event handlers and external references.',
      'ទាញយក SVG markup ពី data:image/svg+xml URI (Base64 អ៊ិនកូដភាគរយ ឬដើម ជាជម្រើសក្នុង url(...) src="...") ឌីកូដ charset និងរាយការណ៍ script event handler និងការយោងខាងក្រៅ។',
    ],
    use: [
      "Use it to inspect or recover an inlined SVG, for example from a stylesheet. To create a data URI use SVG to Data URI; the output is text and is never rendered.",
      "ប្រើដើម្បីពិនិត្យ ឬស្តារ SVG ដែលបានដាក់ក្នុង ឧទាហរណ៍ពី stylesheet។ ដើម្បីបង្កើត data URI ប្រើ SVG to Data URI; លទ្ធផលជាអត្ថបទ ហើយមិនត្រូវបានបង្ហាញទេ។",
    ],
    options: [
      bool("requireSvgMime", true, [
        "Fail when the media type is not image/svg+xml (turn off to read any data URI as text).",
        "បរាជ័យពេលប្រភេទមេឌៀមិនមែន image/svg+xml (បិទដើម្បីអាន data URI ណាមួយជាអត្ថបទ)។",
      ]),
      bool("stripProlog", false, ["Remove the XML declaration and comments from the result.", "លុប declaration XML និងមតិយោបល់ពីលទ្ធផល។"]),
    ],
    samples: [
      {
        input:
          "url(\"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'><circle cx='5' cy='5' r='4' fill='red'/></svg>\")",
      },
      {
        input: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjxzY3JpcHQ+YWxlcnQoMSk8L3NjcmlwdD48L3N2Zz4=",
        options: { stripProlog: true },
      },
    ],
    limits: [
      "The decoded SVG is only shown as text. Charsets other than UTF-8, ASCII, ISO-8859-1, Windows-1252 and UTF-16 are rejected. Input is capped at 2,000,000 characters.",
      "SVG ដែលបានឌីកូដត្រូវបានបង្ហាញជាអត្ថបទប៉ុណ្ណោះ។ charset ក្រៅពី UTF-8, ASCII, ISO-8859-1, Windows-1252 និង UTF-16 ត្រូវបានបដិសេធ។ ទិន្នន័យកំណត់ត្រឹម 2,000,000 តួអក្សរ។",
    ],
  },
  (text, o) => {
    const raw = text.trim();
    const at = raw.search(/data:/i);
    if (at < 0)
      fail("NO_DATA_URI", [
        "No data: URI found. It must start with data:image/svg+xml.",
        "រកមិនឃើញ data: URI ទេ។ វាត្រូវចាប់ផ្តើមដោយ data:image/svg+xml។",
      ]);
    const before = at > 0 ? raw[at - 1] : "";
    let end = raw.length;
    if (before === '"' || before === "'") end = raw.indexOf(before, at);
    else if (before === "(") end = raw.lastIndexOf(")");
    if (end < 0) end = raw.length;
    const uri = raw.slice(at, end).trim();
    const comma = uri.indexOf(",");
    if (comma < 0)
      fail("BAD_DATA_URI", [
        "The data URI has no comma separating the header from the data.",
        "data URI គ្មានសញ្ញាក្បៀសដែលបំបែកបឋមកថាពីទិន្នន័យទេ។",
      ]);
    const params = uri
      .slice(5, comma)
      .split(";")
      .map((p) => p.trim());
    const mime = (params.shift() ?? "").toLowerCase() || "text/plain";
    const isB64 = params.some((p) => p.toLowerCase() === "base64");
    const cs = (params.find((p) => /^charset=/i.test(p))?.slice(8) ?? "utf-8").toLowerCase().replace(/^["']|["']$/g, "");
    if (o.bool("requireSvgMime", true) && mime !== "image/svg+xml")
      fail(
        "NOT_SVG_MIME",
        [
          'The media type is "{mime}", not image/svg+xml. Turn off the check to read it anyway.',
          'ប្រភេទមេឌៀជា "{mime}" មិនមែន image/svg+xml ទេ។ បិទការពិនិត្យដើម្បីអានទោះយ៉ាងណា។',
        ],
        { mime },
      );
    if (!SVG_CHARSETS.includes(cs)) fail("BAD_CHARSET", ERR.badInput, { detail: `unsupported charset "${cs}"` });
    const data = uri.slice(comma + 1);
    const pct = percentDecode(data).text;
    let svg: string;
    if (isB64) {
      const bytes = decodeBase("base64", pct.replace(/\s+/g, ""), { strict: false });
      try {
        svg = new TextDecoder(cs === "utf8" ? "utf-8" : cs === "ascii" || cs === "us-ascii" ? "windows-1252" : cs, {
          fatal: true,
          ignoreBOM: false,
        }).decode(bytes);
      } catch {
        return fail("BAD_CHARSET", ERR.badInput, { detail: `the data is not valid ${cs}` });
      }
    } else svg = pct;
    svg = svg.replace(/^\uFEFF/, "");
    if (o.bool("stripProlog", false)) {
      const r = svgRootIndex(svg);
      if (r > 0) svg = svg.slice(r);
      svg = removeComments(svg);
    }
    const scan = scanSvg(svg);
    const isSvg = svgRootIndex(svg) >= 0;
    const warnings = scanWarnings(scan);
    if (!isSvg) warnings.push("the decoded text does not start with an <svg> element");
    return textOut(
      svg,
      "image.svg",
      {
        mime,
        base64: isB64,
        charset: cs,
        svgBytes: utf8(svg).length,
        looksLikeSvg: isSvg,
        scripts: scan.scripts,
        eventHandlers: scan.eventHandlers.length,
        externalRefs: scan.externalRefs.length,
        warnings: warnings.join("; "),
      },
      "image/svg+xml",
    );
  },
);

export const SVG_TOOLS: Record<string, EncTool> = { "svg-to-data-uri": svgToUriTool, "data-uri-to-svg": dataUriToSvgTool };
