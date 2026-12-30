#!/usr/bin/env node
/* Builds the JSON Tools category from scripts/json-tools-data.mjs:
 *   node scripts/build-json-category.mjs
 * writes  shadowtools-backend/seed-history/category/json-tools.json
 * and adds/refreshes the guide + FAQ entries of these tools in tool-content-seed.json (other tools are left alone).
 * Then run register-client-category.mjs, generate-client-manifest.mjs and sync-client-option-specs.mjs. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GROUP_NAMES, SAMPLE, TOOLS } from "./json-tools-data.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const categoryDir = path.resolve(root, "../backend/seed-history/category");
const FILE_OUTPUTS = new Set(["xlsx", "pdf", "bson", "msgpack", "svg"]);
const ORDER = ["lang", "conv", "edit", "schema", "adv"];

const sorted = [...TOOLS].sort((a, b) => ORDER.indexOf(a.g) - ORDER.indexOf(b.g));
const seen = new Set();
for (const t of sorted) {
  if (seen.has(t.slug)) throw new Error(`duplicate slug ${t.slug}`);
  seen.add(t.slug);
}

const clip = (s, n) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(" ", n - 1)).replace(/[,;:.-]+$/, "") + ".");
const isConverter = (t) => /\bto\b/i.test(t.name) && !/^JSON (Schema|Path|Pointer)/i.test(t.name);
const seoTitle = (t) => {
  const a = isConverter(t) ? `${t.name} Converter - Free Online` : `${t.name} - Free Online Tool`;
  return a.length <= 60 ? a : `${t.name} - Free Online`.slice(0, 60);
};
const seoDesc = (t) => {
  const d = t.d.replace(/\.$/, "") + ".";
  const tails = [
    " Free, no sign-up, and it runs in your browser so your data is never uploaded.",
    " Free, no sign-up, and your data stays in your browser.",
    " Free and private, in your browser.",
    "",
  ];
  const tail = tails.find((x) => d.length + x.length <= 158) ?? "";
  return d.length + tail.length <= 158 ? d + tail : clip(d, 158);
};

const entries = sorted.map((t, i) => {
  const ins = t.in ?? [];
  const options = [...ins, ...t.opts];
  const out = t.out && FILE_OUTPUTS.has(t.out) ? t.out : "text";
  const hasFile = !!t.files;
  return {
    code: `json_${String(i + 1).padStart(3, "0")}`,
    slug: t.slug,
    categoryCode: "cat_json",
    name: t.name,
    khName: t.kh,
    shortDescription: t.d,
    khShortDesc: t.dk,
    limitations: `Runs in your browser. Input up to 5 million characters${hasFile ? " or a file up to 25 MB" : ""}. ${t.n}`,
    group: t.g,
    strategy: "CLIENT_SIDE",
    engineCode: t.slug,
    status: "READY",
    sortOrder: i + 1,
    seoTitle: seoTitle(t),
    seoDescription: seoDesc(t),
    keywords: [...new Set([t.name.toLowerCase(), ...t.kw.map((k) => k.toLowerCase())])],
    related: t.rel,
    definition: { files: hasFile ? t.files : null, options, output: out },
  };
});
fs.writeFileSync(path.join(categoryDir, "json-tools.json"), JSON.stringify(entries, null, 2) + "\n");

// ------------------------------------------------------------------ guide + FAQ
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const labelsEn = (t) => t.opts.map((o) => o.label);
const labelsKh = (t) => t.opts.map((o) => o.labelKh || o.label);
const inLabel = (t) => {
  const i = (t.in ?? [])[0];
  return i ? i.label : null;
};

function steps(t) {
  const ins = (t.in ?? []).map((i) => i.label);
  const en = [];
  const kh = [];
  const first =
    ins.length > 1
      ? `Paste ${ins.map((x) => `"${x}"`).join(" and ")} in the boxes, or press Try an example.`
      : ins.length === 1
        ? `Paste your ${ins[0]} in the box, or press Try an example.`
        : t.files
          ? `Add your ${t.files.label.replace(/\s*\(.*\)/, "")} with Choose files.`
          : `Press Try an example, or fill in the boxes.`;
  const firstKh =
    ins.length > 1
      ? `បិទភ្ជាប់ ${ins.map((x) => `"${x}"`).join(" និង ")} ក្នុងប្រអប់ ឬចុច Try an example។`
      : ins.length === 1
        ? `បិទភ្ជាប់ ${ins[0]} របស់អ្នកក្នុងប្រអប់ ឬចុច Try an example។`
        : t.files
          ? `បន្ថែមឯកសាររបស់អ្នកដោយ Choose files។`
          : `ចុច Try an example ឬបំពេញប្រអប់។`;
  en.push(first);
  kh.push(firstKh);
  if (t.files && ins.length) {
    en.push(`You can also add a file with Choose files (${t.files.accept.join(", ")}).`);
    kh.push(`អ្នកក៏អាចបន្ថែមឯកសារដោយ Choose files (${t.files.accept.join(", ")}) ដែរ។`);
  }
  if (t.opts.length) {
    en.push(
      `Set the options: ${labelsEn(t).slice(0, 4).join(", ")}${t.opts.length > 4 ? " and more" : ""}. The defaults already work for most cases.`,
    );
    kh.push(
      `កំណត់ជម្រើស៖ ${labelsKh(t).slice(0, 4).join(", ")}${t.opts.length > 4 ? " និងច្រើនទៀត" : ""}។ តម្លៃលំនាំដើមដំណើរការបានសម្រាប់ករណីភាគច្រើន។`,
    );
  }
  en.push(`Press Run. ${t.d.replace(/\.$/, "")}.`);
  kh.push(`ចុច Run។ ${t.dk}`);
  en.push("Copy the result or download it. Nothing is uploaded, so you can close the page when you are done.");
  kh.push("ចម្លង ឬទាញយកលទ្ធផល។ គ្មានអ្វីត្រូវបានផ្ទុកឡើងទេ ដូច្នេះអ្នកអាចបិទទំព័របានពេលរួចរាល់។");
  return { en, kh };
}
const ol = (l) => `<ol>${l.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>`;

const groupFaq = {
  lang: [
    [
      "Is the generated code ready to use?",
      "តើកូដដែលបានបង្កើតត្រៀមប្រើហើយឬ?",
      "It is a good starting point, made from the shape of your sample. Rename things and add rules that your sample cannot show, and check it with your own compiler.",
      "វាជាចំណុចចាប់ផ្តើមល្អ បង្កើតពីរូបរាងនៃគំរូរបស់អ្នក។ ប្តូរឈ្មោះ និងបន្ថែមច្បាប់ដែលគំរូមិនអាចបង្ហាញ ហើយពិនិត្យជាមួយ compiler របស់អ្នក។",
    ],
  ],
  conv: [
    [
      "Can I convert the result back?",
      "តើខ្ញុំអាចបម្លែងលទ្ធផលត្រឡប់មកវិញបានទេ?",
      'Often yes, but not always without loss. The note under "Good to know" tells you what the other format cannot keep, such as types or nulls.',
      'ជាញឹកញាប់បាន ប៉ុន្តែមិនមែនជានិច្ចដោយគ្មានការបាត់បង់ទេ។ កំណត់ចំណាំក្នុង "ល្អដឹង" ប្រាប់អ្នកថាទ្រង់ទ្រាយម្ខាងទៀតមិនអាចរក្សាអ្វី ដូចជាប្រភេទ ឬ null។',
    ],
  ],
  edit: [
    [
      "Will my data change?",
      "តើទិន្នន័យរបស់ខ្ញុំនឹងផ្លាស់ប្តូរទេ?",
      "Only in the way the tool describes. Values are never guessed, and if something looks wrong you get a clear message instead of a silent change.",
      "មានតែតាមរបៀបដែលឧបករណ៍ពិពណ៌នា។ មិនទាយតម្លៃទេ ហើយបើមានអ្វីមើលទៅខុស អ្នកទទួលបានសារច្បាស់លាស់ជំនួសឱ្យការផ្លាស់ប្តូរដោយស្ងាត់ៗ។",
    ],
  ],
  schema: [
    [
      "Is the result ready for production?",
      "តើលទ្ធផលត្រៀមសម្រាប់ផលិតកម្មហើយឬ?",
      "It is built from the data you give, so it knows only that data. Check types, required fields and names, and add the rules your project needs.",
      "វាត្រូវបានបង្កើតពីទិន្នន័យដែលអ្នកផ្តល់ ដូច្នេះវាស្គាល់តែទិន្នន័យនោះ។ ពិនិត្យប្រភេទ វាលចាំបាច់ និងឈ្មោះ ហើយបន្ថែមច្បាប់ដែលគម្រោងត្រូវការ។",
    ],
  ],
  adv: [
    [
      "Can the expression run harmful code?",
      "តើកន្សោមអាចដំណើរការកូដអាក្រក់បានទេ?",
      "No. Expressions and queries are read by a small safe parser. The tool never uses eval or runs anything you type.",
      "ទេ។ កន្សោម និងសំណួរត្រូវបានអានដោយ parser តូចដែលសុវត្ថិភាព។ ឧបករណ៍មិនដែលប្រើ eval ឬដំណើរការអ្វីដែលអ្នកវាយទេ។",
    ],
  ],
};

const seedPath = path.join(categoryDir, "tool-content-seed.json");
const seed = JSON.parse(fs.readFileSync(seedPath, "utf8"));
for (const t of sorted) {
  const s = steps(t);
  const sections = [
    {
      sectionKey: "how_to_use",
      sectionType: "STEPS",
      sortOrder: 1,
      titleEn: "How to use",
      titleKh: "របៀបប្រើប្រាស់",
      bodyHtmlEn: ol(s.en),
      bodyHtmlKh: ol(s.kh),
    },
    {
      sectionKey: "about",
      sectionType: "HTML",
      sortOrder: 2,
      titleEn: "About this tool",
      titleKh: "អំពីឧបករណ៍នេះ",
      bodyHtmlEn: `<p>${esc(t.d)} ${esc(t.name)} is part of the Learning Mode JSON collection and runs completely in your browser.</p>`,
      bodyHtmlKh: `<p>${esc(t.dk)} ${esc(t.kh)} ជាផ្នែកមួយនៃបណ្តុំ JSON របស់ Learning Mode ហើយដំណើរការទាំងស្រុងក្នុងកម្មវិធីរុករករបស់អ្នក។</p>`,
    },
    {
      sectionKey: "good_to_know",
      sectionType: "HTML",
      sortOrder: 3,
      titleEn: "Good to know",
      titleKh: "ល្អដឹង",
      bodyHtmlEn: `<p>${esc(t.n)}</p><p>Input can be up to 5 million characters${t.files ? " or a file up to 25 MB" : ""}. Very large data can take a few seconds and uses your computer's memory.</p>`,
      bodyHtmlKh: `<p>${esc(t.nk)}</p><p>ទិន្នន័យចូលអាចមានរហូតដល់ 5 លានតួអក្សរ${t.files ? " ឬឯកសារដល់ 25 MB" : ""}។ ទិន្នន័យធំខ្លាំងអាចចំណាយពេលពីរបីវិនាទី ហើយប្រើអង្គចងចាំកុំព្យូទ័ររបស់អ្នក។</p>`,
    },
    {
      sectionKey: "privacy",
      sectionType: "PRIVACY",
      sortOrder: 4,
      titleEn: "Privacy",
      titleKh: "ឯកជនភាព",
      bodyHtmlEn:
        "<p>Your data is processed in your browser and never uploaded. It is not sent to our servers or to any outside service, and it is not saved in your history.</p>",
      bodyHtmlKh:
        "<p>ទិន្នន័យរបស់អ្នកត្រូវបានដំណើរការក្នុងកម្មវិធីរុករករបស់អ្នក ហើយមិនត្រូវបានផ្ទុកឡើងទេ។ វាមិនត្រូវបានផ្ញើទៅម៉ាស៊ីនមេរបស់យើង ឬសេវាខាងក្រៅណាមួយទេ ហើយមិនត្រូវបានរក្សាទុកក្នុងប្រវត្តិទេ។</p>",
    },
  ];
  const g = groupFaq[t.g][0];
  const faqs = [
    [
      "Is my data uploaded?",
      "តើទិន្នន័យរបស់ខ្ញុំត្រូវបានផ្ទុកឡើងទេ?",
      `No. ${t.name} runs in your browser. Your data stays on your device.`,
      `ទេ។ ${t.kh} ដំណើរការក្នុងកម្មវិធីរុករករបស់អ្នក។ ទិន្នន័យនៅលើឧបករណ៍របស់អ្នក។`,
    ],
    [`What does ${t.name} do?`, `តើ ${t.kh} ធ្វើអ្វី?`, t.d, t.dk],
    ["Are there any limits?", "តើមានដែនកំណត់អ្វីទេ?", t.n, t.nk],
    g,
  ].map(([q, qk, a, ak], i) => ({
    questionEn: q,
    questionKh: qk,
    answerHtmlEn: `<p>${esc(a)}</p>`,
    answerHtmlKh: `<p>${esc(ak)}</p>`,
    sortOrder: i + 1,
  }));
  seed[t.slug] = { sections, faqs };
}
fs.writeFileSync(seedPath, JSON.stringify(seed, null, 2) + "\n");
console.log(`json-tools.json: ${entries.length} tools; seed updated`);
console.log(Object.fromEntries(ORDER.map((g) => [GROUP_NAMES[g][0], entries.filter((e) => e.group === g).length])));
void SAMPLE;
void inLabel;
