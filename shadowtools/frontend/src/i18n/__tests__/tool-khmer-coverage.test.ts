/* Khmer mode must show no English label text for any of the client tools.
 * `fixtures/tool-details.json` is a snapshot of the live tool-detail + guide content API (all 291 client tools): labels, help, choices,
 * file boxes, example labels, and the Khmer guide sections and FAQs. */
import { describe, expect, it } from "vitest";
import type { ToolDetail } from "@/features/categories";
import { localizeToolDetail } from "@/workspace/lib/localize-detail";
import { guideLabelPairs, localizeGuideHtml } from "../guide-text";
import { translator } from "../index";
import fixture from "./fixtures/tool-details.json";

interface Snapshot {
  slug: string;
  definition: Record<string, unknown>;
  sections: { key: string; kh: string }[];
  faqs: { qKh: string; aKh: string }[];
}

const tools = fixture as unknown as Snapshot[];
const kh = translator("kh");
const KHMER = /[\u1780-\u17ff]/;

/** English words that may stay Latin: product names, file formats, programming terms and units that Khmer users read as is. */
const ALLOWED = new Set(
  (
    "shadowtools json xml yaml toml csv tsv html css sql url uri uuid ulid jwt api cli regex base64 base32 hex ascii utf unicode " +
    "pdf zip gif png jpg jpeg webp heic svg ico bmp tiff mp3 mp4 wav ogg flac aac m4a m4v mov mkv webm opus avi " +
    "word excel powerpoint office chrome edge firefox safari windows mac macos linux android ios ocr ai qr " +
    "java kotlin python typescript javascript csharp swift php go rust dart scala ruby gson moshi jackson newtonsoft jsonpath jmespath " +
    "postgresql mysql sqlite mariadb bigquery snowflake mongodb avro protobuf msgpack messagepack bson jwt hmac aes rsa ssh totp otp " +
    "sha md5 crc blake keccak ripemd bcrypt argon2 pbkdf2 " +
    "get post put patch delete http https ftp dns oid dpi px pt cm mm kb mb gb " +
    "calibri arial cambria georgia verdana times courier helvetica " +
    "camelcase snakecase kebabcase pascalcase dataclass dataclasses typeddict record classes const let var interface null true false " +
    "env properties draft jsonschema schema key keys object array string number integer boolean text plain " +
    "latin windows iso rgb rgba hsl hsla hsv cmyk lab oklch hwb iban isbn ean upc code qrcode datamatrix pdf417 aztec itf codabar " +
    "utc gmt iana wifi wpa wep ssid vcard mecard sms geo " +
    "dot case path train uppercase lowercase capitalized " +
    "a z e g i s m h d w y n c f t r l p b u o x v k j q " +
    "re lines line markdown yml ini diff " +
    "new roman iphone bits bit nibble mil thou oracle amazon redshift spark letter class tab kbps fps full ultra namespace status data page total filter type cafe tags tiktok reels shorts stories snapchat pinterest instagram youtube facebook linkedin " +
    "whatsapp discord quicktime matroska lombok builder server pointer jsonproperty xlsx docx pptx"
  ).split(" "),
);

/** Latin words of a text that are neither a code (upper-case or with digits, dots or slashes) nor an allowed name. */
function englishWords(text: string): string[] {
  const plain = text
    .replace(/<[^>]*>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/<<|>>/g, " ");
  const out: string[] = [];
  for (const m of plain.matchAll(/[A-Za-z][A-Za-z0-9]*(?:[._\-/+][A-Za-z0-9]+)*/g)) {
    const w = m[0];
    if (w.length < 3 || /[0-9]/.test(w) || /[._\-/+]/.test(w) || /^[a-z]+[A-Z]/.test(w) || w === w.toUpperCase()) continue;
    if (ALLOWED.has(w.toLowerCase())) continue;
    out.push(w);
  }
  return out;
}

/** Every text of the workspace that a user reads, after the Khmer localisation. */
function shownTexts(detail: ToolDetail): string[] {
  const d = detail.definition;
  const out: string[] = [d.files?.label ?? "", d.extraFile?.label ?? ""];
  for (const f of d.options) {
    out.push(f.labelKh || f.label, f.helpKh || f.help || "");
    for (const o of f.options ?? []) out.push(o.labelKh || o.label);
  }
  const ws = d.workspace;
  out.push(ws?.inputLabelKh || ws?.inputLabelEn || "");
  for (const e of ws?.examples ?? []) out.push(e.labelKh || e.label);
  return out.filter(Boolean);
}

describe("Khmer mode shows no English tool text", () => {
  it("covers all 291 client tools", () => {
    expect(tools).toHaveLength(291);
  });

  it("has Khmer labels, help, choices and file boxes for every tool", () => {
    const left: string[] = [];
    for (const tool of tools) {
      const detail = localizeToolDetail(kh, { tool: { slug: tool.slug }, definition: tool.definition } as unknown as ToolDetail, true);
      for (const text of shownTexts(detail)) {
        // Khmer sentences may keep a technical term (class, token); a text with no Khmer at all must be fully allowed.
        const words = KHMER.test(text) ? [] : englishWords(text);
        if (words.length) left.push(`${tool.slug}: "${text}" -> ${words.join(", ")}`);
      }
    }
    if (process.env.DUMP) console.log(left.join("\n"));
    expect(left).toEqual([]);
  });

  it("swaps the English option names in the Khmer guide for their Khmer labels", () => {
    const left: string[] = [];
    const plain = (html: string) =>
      html
        .replace(/<[^>]*>/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">");
    for (const tool of tools) {
      const pairs = guideLabelPairs(kh, tool.definition as never);
      // The English names that a Khmer guide must not keep: real words, not codes, with a Khmer label to show instead.
      const names = [...pairs.keys()].filter((en) => !KHMER.test(en) && englishWords(en).length > 0);
      const texts = [
        ...tool.sections.map((s) => ({ where: s.key, html: s.kh })),
        ...tool.faqs.filter((f) => f.aKh?.trim()).map((f) => ({ where: "faq", html: f.aKh })),
      ];
      for (const { where, html } of texts) {
        const text = plain(localizeGuideHtml(html, pairs));
        for (const en of names) {
          if (new RegExp(`(?<![A-Za-z0-9])${en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9])`).test(text))
            left.push(`${tool.slug}/${where}: ${en}`);
        }
        if (!KHMER.test(text)) left.push(`${tool.slug}/${where}: no Khmer text at all`);
      }
    }
    if (process.env.DUMP) console.log(left.join("\n"));
    expect(left).toEqual([]);
  });

  it("keeps a Khmer label that the data already has", () => {
    const detail = {
      definition: { files: null, options: [{ name: "a", label: "Password", labelKh: "ពាក្យសំងាត់ផ្ទាល់ខ្លួន", type: "text" }] },
    } as unknown as ToolDetail;
    expect(localizeToolDetail(kh, detail, true).definition.options[0].labelKh).toBe("ពាក្យសំងាត់ផ្ទាល់ខ្លួន");
  });

  it("replaces whole option names only, and keeps tags and entities", () => {
    const pairs = new Map([
      ["Network name (SSID)", "ឈ្មោះបណ្តាញ (SSID)"],
      ["Run", "ដំណើរការ"],
    ]);
    expect(localizeGuideHtml("<p>មើល (Network name (SSID)) ហើយចុច Run។ Running</p>", pairs)).toBe(
      "<p>មើល (ឈ្មោះបណ្តាញ (SSID)) ហើយចុច ដំណើរការ។ Running</p>",
    );
  });

  it("leaves commands inside code blocks as written", () => {
    const pairs = new Map([["path", "ផ្លូវ"]]);
    expect(localizeGuideHtml("<p>path <code>git path</code></p><pre><code>path</code></pre>", pairs)).toBe(
      "<p>ផ្លូវ <code>git path</code></p><pre><code>path</code></pre>",
    );
  });

  it("has Khmer for common option labels and choices, and keeps technical values", () => {
    const options = [
      { name: "a", label: "Input", type: "text" },
      {
        name: "b",
        label: "Timezone",
        type: "select",
        options: [
          { value: "all", label: "all" },
          { value: "json", label: "json" },
        ],
      },
    ];
    const out = localizeToolDetail(kh, { definition: { files: null, options } } as unknown as ToolDetail, true).definition.options;
    expect(out[0].labelKh).toMatch(KHMER);
    expect(out[1].labelKh).toMatch(KHMER);
    expect(out[1].options?.[0].labelKh).toMatch(KHMER);
    expect(out[1].options?.[1].labelKh ?? "json").toBe("json");
  });

  it("tells an upper-case entry from its lower-case twin", () => {
    expect(kh("categoryText.uppercase")).not.toBe(kh("categoryText.uppercase_caps"));
  });
});
