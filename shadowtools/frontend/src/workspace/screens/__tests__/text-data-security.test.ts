import { describe, expect, it } from "vitest";
import type { OptionField, ToolDetail } from "@/features/categories";
import { loadClientTool } from "@/tools/registry";
import { withDefaults, type OptionValues } from "@/components/tools/options-form";
import { inferShape } from "../../lib/infer";
import { isSensitiveField, isSensitiveTool } from "../../lib/sensitive";
import { getToolScreen } from "../../registry";
import "../index";
import { CSV_SAMPLES } from "../text-data-security/csv-panels";
import en from "@/i18n/messages/en.json";
import kh from "@/i18n/messages/kh.json";
import defs from "./definitions.json";

type Def = { categorySlug: string; engineCode: string; files: ToolDetail["definition"]["files"]; options: OptionField[] };
const DEFS = defs as unknown as Record<string, Def>;
const SLUGS = Object.keys(DEFS);

const detailOf = (slug: string) =>
  ({
    tool: { slug, categorySlug: DEFS[slug].categorySlug, engineCode: DEFS[slug].engineCode, name: slug },
    definition: { files: DEFS[slug].files, options: DEFS[slug].options },
  }) as unknown as ToolDetail;

describe("text, CSV and security screens", () => {
  it("covers all 19 tools of the family", () => {
    expect(SLUGS).toHaveLength(19);
  });

  it.each(SLUGS)("%s resolves a screen and a layout whose options all exist", async (slug) => {
    const screen = getToolScreen(slug, DEFS[slug].categorySlug);
    expect(screen).toBeDefined();
    expect(screen?.legacy).not.toBe(true);
    const engine = await loadClientTool(slug);
    expect(engine).toBeTruthy();
    const names = new Set(DEFS[slug].options.map((o) => o.name));
    for (const n of [...(screen?.basicOptions ?? []), ...(screen?.inlineOptions ?? []), ...(screen?.panelOptions ?? [])])
      expect(names.has(n), `${slug}: unknown option ${n}`).toBe(true);
    const shape = inferShape(detailOf(slug), engine, screen);
    expect(["editor-output", "form-result", "file-batch"]).toContain(shape.layout);
    // an option is shown in one place only
    const all = [...shape.inlineFields, ...shape.optionFields].map((f) => f.name);
    expect(new Set(all).size).toBe(all.length);
    for (const p of screen?.panelOptions ?? []) expect(all).not.toContain(p);
  });

  it("text tools run on their own example input", async () => {
    for (const slug of SLUGS.filter((s) => DEFS[s].categorySlug === "text-tools")) {
      const engine = (await loadClientTool(slug))!;
      const opts: Record<string, unknown> = {};
      for (const f of DEFS[slug].options) if (f.example !== undefined) opts[f.name] = f.example;
      const out = await engine.run({ text: "", options: withDefaults(DEFS[slug].options, opts as OptionValues) });
      expect(out.text, slug).toBeTruthy();
    }
  });

  it("CSV tools run on their sample file", async () => {
    for (const slug of SLUGS.filter((s) => DEFS[s].categorySlug === "data-csv-tools")) {
      const engine = (await loadClientTool(slug))!;
      const s = CSV_SAMPLES[slug];
      const file = new File([s.csv], "sample.csv", { type: "text/csv" });
      const out = await engine.run({ text: "", options: withDefaults(DEFS[slug].options, s.options ?? {}), files: [file] });
      expect(out.text !== undefined || out.file !== undefined || (out.items?.length ?? 0) > 0, slug).toBe(true);
      if (slug === "filter-csv-rows") expect(out.meta?.rows).toBe(4);
    }
  });

  it("security tools run: entropy, TOTP and key generation", async () => {
    const run = async (slug: string, extra: Record<string, unknown> = {}) =>
      (await loadClientTool(slug))!.run({ text: "", options: withDefaults(DEFS[slug].options, extra as OptionValues) });
    const e = await run("password-entropy-crack-time-calculator", { password: "Tr0ub4dor&3" });
    expect(e.json?.entropyBits).toBeGreaterThan(50);
    const t = await run("totp-2fa-authenticator-helper", {
      at_time: "59",
      secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
      digits: "8",
      algorithm: "SHA1",
    });
    expect(t.json?.currentCode).toBe("94287082");
    const k = await run("ssh-keypair-generator", { type: "ed25519" });
    expect(String(k.json?.publicKey)).toMatch(/^ssh-ed25519 /);
    const enc = await run("aes-gcm-text-encryptor", { mode: "encrypt", text: "hello", password: "pw-test-1", iterations: 100000 });
    const dec = await run("aes-gcm-text-encryptor", {
      mode: "decrypt",
      text: enc.json?.encryptedText,
      password: "pw-test-1",
      iterations: 100000,
    });
    expect(dec.json?.decryptedText).toBe("hello");
  });

  it("never remembers or shares security tool input", () => {
    for (const slug of SLUGS.filter((s) => DEFS[s].categorySlug === "security-privacy-tools"))
      expect(isSensitiveTool(slug, "security-privacy-tools")).toBe(true);
    for (const slug of SLUGS.filter((s) => DEFS[s].categorySlug !== "security-privacy-tools"))
      expect(isSensitiveTool(slug, DEFS[slug].categorySlug)).toBe(false);
    expect(DEFS["aes-gcm-text-encryptor"].options.filter(isSensitiveField).map((f) => f.name)).toContain("password");
    expect(DEFS["totp-2fa-authenticator-helper"].options.filter(isSensitiveField).map((f) => f.name)).toContain("secret");
  });

  it("Khmer covers every English screen string", () => {
    expect(Object.keys(kh.screens.tds).sort()).toEqual(Object.keys(en.screens.tds).sort());
    for (const v of Object.values(kh.screens.tds)) expect(v.trim()).not.toBe("");
  });
});
