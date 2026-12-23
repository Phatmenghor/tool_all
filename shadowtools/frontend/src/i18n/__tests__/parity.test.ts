import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import kh from "../messages/kh.json";
import { allKeys } from "@/workspace/screens/calc-units-color-qr/messages";
import { TDS_TEXT } from "@/workspace/screens/text-data-security/i18n";
import { PDF_UI_KH } from "@/components/tools/pdf/pdf-ui-i18n";
import { MEDIA_STRINGS } from "@/workspace/media/media-i18n";

type Tree = { [k: string]: string | Tree };

function flatten(tree: Tree, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  for (const [k, v] of Object.entries(tree)) {
    if (typeof v === "string") out[prefix + k] = v;
    else flatten(v, `${prefix}${k}.`, out);
  }
  return out;
}

const vars = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();

describe("message files", () => {
  const e = flatten(en as Tree);
  const k = flatten(kh as Tree);

  it("have the same keys in English and Khmer", () => {
    expect(Object.keys(e).filter((key) => !(key in k))).toEqual([]);
    expect(Object.keys(k).filter((key) => !(key in e))).toEqual([]);
  });

  it("keep the same {{placeholders}} in both languages", () => {
    const bad = Object.keys(e).filter((key) => key in k && vars(e[key]).join() !== vars(k[key]).join());
    expect(bad).toEqual([]);
  });

  it("have no empty Khmer text", () => {
    expect(Object.keys(k).filter((key) => k[key].trim() === "")).toEqual([]);
  });
});

describe("family message bundles", () => {
  it("calculator screens: every English key has a Khmer one", () => {
    const en = new Set(allKeys("en"));
    expect(allKeys("kh").filter((key) => !en.has(key))).toEqual([]);
    const kh = new Set(allKeys("kh"));
    expect([...en].filter((key) => !kh.has(key))).toEqual([]);
  });

  it("text/data/security screens: same keys", () => {
    expect(Object.keys(TDS_TEXT.kh).sort()).toEqual(Object.keys(TDS_TEXT.en).sort());
  });

  it("media studio: same keys", () => {
    expect(Object.keys(MEDIA_STRINGS.kh).sort()).toEqual(Object.keys(MEDIA_STRINGS.en).sort());
  });

  it("PDF page tools: Khmer lines keep the English {{placeholders}}", () => {
    const bad = Object.entries(PDF_UI_KH).filter(([en, kh]) => vars(en).join() !== vars(kh).join() && !en.startsWith("verb:"));
    expect(bad.map(([en]) => en)).toEqual([]);
  });
});
