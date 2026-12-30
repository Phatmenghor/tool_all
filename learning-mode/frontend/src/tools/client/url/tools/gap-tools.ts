/* URL Tools: Short URL QR Code Generator, Short URL Alias Generator, Nginx Redirect Rule Generator and Apache Redirect Rule Generator. */
import { inputD, invalid, lines, opt, selD, tool } from "../core/c-kit";
import { ShortLinkError, checkAlias, createLinks } from "../core/c-shortlink-api";
import { out, type Pair, type UrlTool } from "../core/spec";
import { qrSvg } from "./builders-links";
import { redirectConfig } from "./code-redirect";

// ------------------------------------------------------------------------------------------------- short URL QR code
const COLOR = /^#[0-9a-fA-F]{6}$/;
const shortQr = tool({
  kh: "កម្មវិធីបង្កើត QR Code នៃ URL ខ្លី",
  ov: [
    "Draws a QR code (SVG) for a short link. Paste an existing short link, or turn on 'shorten' to create one with the Learning Mode short-link service first.",
    "គូរ QR code (SVG) សម្រាប់តំណខ្លី។ បិទភ្ជាប់តំណខ្លីដែលមានស្រាប់ ឬបើក 'shorten' ដើម្បីបង្កើតមួយជាមួយសេវាតំណខ្លីរបស់ Learning Mode ជាមុន។",
  ],
  use: [
    "Use it for print, packaging and slides, where a short link gives a simpler, easier to scan code than a long address.",
    "ប្រើសម្រាប់ការបោះពុម្ព ការវេចខ្ចប់ និងស្លាយ ដែលតំណខ្លីផ្តល់កូដសាមញ្ញជាង ស្កេនងាយជាងអាសយដ្ឋានវែង។",
  ],
  limit: [
    "Without 'shorten' nothing leaves the browser and the code simply encodes your text. With 'shorten' the address is sent to the short-link service (limited per client, no loopback or private addresses) and the manage token is not shown here. A printed code keeps pointing at the short link, so the link must not expire or be deleted. Scan the result with a phone before printing.",
    "ដោយគ្មាន 'shorten' គ្មានអ្វីចាកចេញពីកម្មវិធីរុករកទេ ហើយកូដគ្រាន់តែអ៊ិនកូដអត្ថបទរបស់អ្នក។ ជាមួយ 'shorten' អាសយដ្ឋានត្រូវបានផ្ញើទៅសេវាតំណខ្លី (មានកម្រិតក្នុង client គ្មានអាសយដ្ឋាន loopback ឬឯកជន) ហើយ manage token មិនត្រូវបានបង្ហាញទីនេះទេ។ កូដដែលបោះពុម្ពនៅតែចង្អុលទៅតំណខ្លី ដូច្នេះតំណមិនត្រូវផុតកំណត់ ឬត្រូវបានលុបទេ។ ស្កេនលទ្ធផលដោយទូរស័ព្ទមុនបោះពុម្ព។",
  ],
  input: true,
  volatile: true,
  options: [
    inputD(["The short link (or any address) to encode.", "តំណខ្លី (ឬអាសយដ្ឋានណាមួយ) ដែលត្រូវអ៊ិនកូដ។"]),
    opt("shorten", "boolean", ["Create a short link first and encode that.", "បង្កើតតំណខ្លីជាមុន ហើយអ៊ិនកូដវា។"], { default: false }),
    selD("errorCorrection", ["L", "M", "Q", "H"], "M", ["Error correction level.", "កម្រិតកែកំហុស។"]),
    opt("scale", "number", ["Pixels per module (1 to 40).", "ភីកសែលក្នុងម៉ូឌុល (១ ដល់ ៤០)។"], { default: 8, min: 1, max: 40 }),
    opt("border", "number", ["Quiet zone in modules (0 to 16).", "តំបន់ស្ងាត់ជាម៉ូឌុល (០ ដល់ ១៦)។"], { default: 4, min: 0, max: 16 }),
    opt("dark", "text", ["Dark module color (#RRGGBB).", "ពណ៌ម៉ូឌុលងងឹត (#RRGGBB)។"], { default: "#000000" }),
    opt("light", "text", ["Background color (#RRGGBB).", "ពណ៌ផ្ទៃខាងក្រោយ (#RRGGBB)។"], { default: "#ffffff" }),
  ],
  samples: [
    { input: "https://example.com/s/abc123" },
    { input: "https://example.com/s/promo-2026", errorCorrection: "H", scale: 4, border: 2, dark: "#1a1a2e", light: "#f5f5f5" },
  ],
  related: ["qr-code-url-generator", "url-shortener", "custom-short-url-generator"],
  refs: ["rfc3986"],
  run: async (o, text) => {
    let target = text.trim();
    if (!target) invalid("enter a link");
    const dark = o.str("dark", "#000000") ?? "#000000";
    const light = o.str("light", "#ffffff") ?? "#ffffff";
    if (!COLOR.test(dark) || !COLOR.test(light)) invalid("colors must be #RRGGBB");
    let created = false;
    if (o.bool("shorten", false)) {
      try {
        const res = await createLinks({ url: target });
        const link = res.links[0];
        const short = link?.shortUrl;
        if (!link?.ok || !short) return invalid(link?.error ?? "the short link could not be created");
        target = short;
        created = true;
      } catch (e) {
        if (e instanceof ShortLinkError) invalid(e.message);
        throw e;
      }
    }
    const svg = qrSvg(
      target,
      o.choice("errorCorrection", ["L", "M", "Q", "H"], "M"),
      o.int("scale", 8, 1, 40),
      o.int("border", 4, 0, 16),
      dark,
      light,
    );
    return out(svg, "short-url-qr.svg", { encoded: target, shortened: created }, "image/svg+xml");
  },
});

// ------------------------------------------------------------------------------------------------- short URL alias generator
const WORDS_A = [
  "quick",
  "bright",
  "calm",
  "bold",
  "swift",
  "green",
  "blue",
  "happy",
  "lucky",
  "smart",
  "fresh",
  "clear",
  "prime",
  "solid",
  "sunny",
];
const WORDS_B = [
  "fox",
  "river",
  "star",
  "cloud",
  "pixel",
  "leaf",
  "stone",
  "spark",
  "wave",
  "peak",
  "trail",
  "orbit",
  "bridge",
  "garden",
  "harbor",
];
const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

function seeded(seed: string): () => number {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0;
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const secureRandom = (): number => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 4294967296;
};
const slugify = (s: string): string =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const aliasGen = tool({
  kh: "កម្មវិធីបង្កើត Alias នៃ URL ខ្លី",
  ov: [
    "Suggests valid short-link aliases (a-z, 0-9, _ and -, 3 to 32 characters): random, word pairs, or built from a title you type. Optionally checks which ones are still free.",
    "ស្នើ alias តំណខ្លីដែលត្រឹមត្រូវ (a-z 0-9 _ និង - ពី ៣ ដល់ ៣២ តួ)៖ ចៃដន្យ ពាក្យពីរ ឬបង្កើតពីចំណងជើងដែលអ្នកវាយ។ អាចពិនិត្យថាមួយណានៅទំនេរ។",
  ],
  use: [
    "Use it to find a memorable alias for a campaign link before you create it.",
    "ប្រើដើម្បីរកស្វែង alias ងាយចងចាំសម្រាប់តំណយុទ្ធនាការ មុនពេលបង្កើតវា។",
  ],
  limit: [
    "Suggestions are only valid in form: reserved or taken aliases are known to the service alone, so turn on 'check' to ask it (the check does not reserve anything, and free now can be taken later). Random aliases are not secrets: short links are public to anyone who guesses them. With a seed the output repeats, without one it uses secure randomness.",
    "ការស្នើមានត្រឹមត្រូវតែទម្រង់៖ alias ដែលបានរក្សាទុក ឬត្រូវបានយក មានតែសេវាដឹង ដូច្នេះបើក 'check' ដើម្បីសួរវា (ការពិនិត្យមិនរក្សាទុកអ្វីទេ ហើយទំនេរឥឡូវអាចត្រូវបានយកក្រោយ)។ alias ចៃដន្យមិនមែនសម្ងាត់ទេ៖ តំណខ្លីបើកចំហដល់អ្នកដែលទាយបាន។ ជាមួយគ្រាប់ពូជលទ្ធផលដដែល បើគ្មានវាប្រើភាពចៃដន្យសុវត្ថិភាព។",
  ],
  input: true,
  volatile: true,
  options: [
    inputD(["Optional title or keywords to build the alias from.", "ចំណងជើង ឬពាក្យគន្លឹះជាជម្រើស ដើម្បីបង្កើត alias។"], false),
    selD("style", ["words", "random", "title"], "words", [
      "words: two words and a number, random: letters and digits, title: from your text.",
      "words៖ ពាក្យពីរ និងលេខ random៖ អក្សរ និងលេខ title៖ ពីអត្ថបទរបស់អ្នក។",
    ]),
    opt("count", "number", ["How many suggestions (1 to 50).", "ចំនួនការស្នើ (១ ដល់ ៥០)។"], { default: 5, min: 1, max: 50 }),
    opt("length", "number", ["Length of random aliases (3 to 32).", "ប្រវែង alias ចៃដន្យ (៣ ដល់ ៣២)។"], { default: 8, min: 3, max: 32 }),
    opt("seed", "text", ["Optional seed to repeat the same suggestions.", "គ្រាប់ពូជជាជម្រើស ដើម្បីបង្កើតការស្នើដដែល។"], { default: "" }),
    opt("check", "boolean", ["Ask the short-link service which suggestions are free.", "សួរសេវាតំណខ្លីថាការស្នើណាមួយទំនេរ។"], { default: false }),
  ],
  samples: [
    { style: "words", count: 3, seed: "demo" },
    { input: "Spring Sale 2026", style: "title", count: 3, seed: "demo", length: 12 },
  ],
  related: ["short-url-alias-validator", "custom-short-url-generator", "url-slug-generator"],
  refs: ["rfc3986"],
  run: async (o, text) => {
    const style = o.choice("style", ["words", "random", "title"], "words");
    const count = o.int("count", 5, 1, 50);
    const length = o.int("length", 8, 3, 32);
    const seed = (o.str("seed", "") ?? "").trim();
    const rnd = seed ? seeded(seed) : secureRandom;
    const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
    const base = slugify(lines(text, 1, false)[0] ?? "").slice(0, 24);
    if (style === "title" && !base) invalid("enter a title for the title style");
    const found = new Set<string>();
    let guard = 0;
    while (found.size < count && guard++ < count * 50) {
      let a: string;
      if (style === "random") a = Array.from({ length }, () => ALPHABET[Math.floor(rnd() * ALPHABET.length)]).join("");
      else if (style === "title") a = `${base.slice(0, Math.max(3, length - 3))}-${Math.floor(rnd() * 900 + 100)}`;
      else a = `${pick(WORDS_A)}-${pick(WORDS_B)}-${Math.floor(rnd() * 900 + 100)}`;
      a = a.slice(0, 32).replace(/-+$/g, "");
      if (/^[a-z0-9_-]{3,32}$/.test(a)) found.add(a);
    }
    const aliases = [...found];
    if (!o.bool("check", false)) return { style, aliases: aliases.map((alias) => ({ alias })), checked: false };
    const rows: { alias: string; available: boolean; reason: string | null }[] = [];
    for (const alias of aliases) {
      try {
        const r = await checkAlias(alias);
        rows.push({ alias, available: r.available, reason: r.reason });
      } catch (e) {
        if (e instanceof ShortLinkError) invalid(e.message);
        throw e;
      }
    }
    return { style, aliases: rows, checked: true };
  },
});

// ------------------------------------------------------------------------------------------------- redirect rule generators
const RULES_HELP: Pair = [
  "Rules, one per line: from -> to [status]. A from ending in /* is a prefix rule.",
  "ច្បាប់ មួយបន្ទាត់ក្នុងមួយ៖ from -> to [status]។ from ដែលបញ្ចប់ដោយ /* ជាច្បាប់ prefix។",
];
const STATUS: Pair = ["Default status code for rules without one.", "កូដស្ថានភាពលំនាំដើមសម្រាប់ច្បាប់គ្មានកូដ។"];
const CODES = ["301", "302", "303", "307", "308"];

const redirectFor = (target: "nginx" | "apache"): UrlTool => {
  const nginx = target === "nginx";
  const name = nginx ? "Nginx" : "Apache";
  return tool({
    kh: nginx ? "កម្មវិធីបង្កើតច្បាប់ Redirect របស់ Nginx" : "កម្មវិធីបង្កើតច្បាប់ Redirect របស់ Apache",
    ov: [
      nginx
        ? "Writes nginx location blocks with return 301/302/303/307/308 for exact and prefix redirects from a list of from -> to rules."
        : "Writes Apache mod_rewrite RewriteRule lines with [R=301,L] (and so on) for exact and prefix redirects from a list of from -> to rules.",
      nginx
        ? "សរសេរប្លុក location របស់ nginx ជាមួយ return 301/302/303/307/308 សម្រាប់ redirect ពិតប្រាកដ និង prefix ពីបញ្ជីច្បាប់ from -> to។"
        : "សរសេរបន្ទាត់ RewriteRule របស់ Apache mod_rewrite ជាមួយ [R=301,L] (ជាដើម) សម្រាប់ redirect ពិតប្រាកដ និង prefix ពីបញ្ជីច្បាប់ from -> to។",
    ],
    use: [
      `Use it for site migrations, retired pages and path changes on a server that runs ${name}.`,
      `ប្រើសម្រាប់ការផ្លាស់ប្តូរគេហទំព័រ ទំព័រដែលឈប់ប្រើ និងការប្តូរ path លើម៉ាស៊ីនបម្រើដែលដំណើរការ ${name}។`,
    ],
    limit: [
      `Targets must be a path or an absolute http(s) URL, never a value from the request (no open redirect). The ${name} text is generated, not loaded into a real ${name} here: run ${nginx ? "nginx -t" : "apachectl configtest"} before you reload. ${nginx ? "Put it inside the server block." : "Needs mod_rewrite and AllowOverride FileInfo for .htaccess."}`,
      `គោលដៅត្រូវជា path ឬ URL http(s) ពេញលេញ មិនមែនតម្លៃពីសំណើទេ (គ្មាន open redirect)។ អត្ថបទ ${name} ត្រូវបានបង្កើត មិនបានផ្ទុកចូល ${name} ពិតទីនេះទេ៖ ដំណើរការ ${nginx ? "nginx -t" : "apachectl configtest"} មុន reload។ ${nginx ? "ដាក់ក្នុងប្លុក server។" : "ត្រូវការ mod_rewrite និង AllowOverride FileInfo សម្រាប់ .htaccess។"}`,
    ],
    input: true,
    options: [inputD(RULES_HELP), selD("status", CODES, "301", STATUS)],
    samples: [
      { input: "/old-page -> /new-page\n/blog/* -> https://blog.example.com/ 302" },
      { input: "/a -> /b\n/docs/* -> /documentation/", status: "308" },
    ],
    related: [
      "url-redirect-configuration-generator",
      nginx ? "apache-redirect-rule-generator" : "nginx-redirect-rule-generator",
      nginx ? "nginx-location-pattern-generator" : "apache-rewrite-pattern-generator",
    ],
    refs: ["mdn-redirections", "owasp-redirects", "rfc9110"],
    run: (o, text) => {
      const r = redirectConfig(target, lines(text, 500), Number(o.choice("status", CODES, "301")));
      return out(r.text, r.file, { target: r.target, rules: r.count });
    },
  });
};

export const gapTools: Record<string, UrlTool> = {
  "short-url-qr-code-generator": shortQr,
  "short-url-alias-generator": aliasGen,
  "nginx-redirect-rule-generator": redirectFor("nginx"),
  "apache-redirect-rule-generator": redirectFor("apache"),
};
