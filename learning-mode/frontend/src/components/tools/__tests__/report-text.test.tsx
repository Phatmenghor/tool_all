/** Report headings and fixed engine sentences have Khmer for the tools that showed English in the Khmer locale. */
import { describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import type { ClientCategory } from "@/tools/client/slugs";
import { loadFamilySamples } from "@/workspace/lib/family-samples";
import { translator } from "@/i18n";
import { engineText, reportHeading, reportLineText } from "../report-text";

const kh = translator("kh");
const KHMER = /[\u1780-\u17ff]/;
/** Headings that are technical terms and stay in English. */
const TERMS = new Set(["image", "hex", "publicKey", "privateKey", "endpoints", "schemes"]);

const TOOLS: [string, ClientCategory, Record<string, unknown>?][] = [
  ["percentage-calculator", "calculator-tools", { mode: "change", valueA: "15", valueB: "200" }],
  ["timezone-converter", "date-time-tools", { dateTime: "2026-01-01 09:00", fromZone: "Asia/Phnom_Penh", toZones: "UTC" }],
  ["working-days-calculator", "date-time-tools", { startDate: "2026-01-01", endDate: "2026-02-01" }],
  ["api-documentation-to-pdf", "api-tools"],
  ["custom-color-palette-builder", "color-tools", { colors: "#2563eb\n#f97316" }],
  ["docker-image-dependency-analyzer", "docker-tools"],
  ["ssh-keypair-generator", "security-privacy-tools", { type: "ed25519" }],
  ["aes-gcm-text-encryptor", "security-privacy-tools", { mode: "encrypt", text: "hello", password: "pw-test-1", iterations: 100000 }],
  ["password-entropy-crack-time-calculator", "security-privacy-tools", { password: "Tr0ub4dor&3" }],
  ["jwks-key-rotation-simulator", "jwt-tools"],
  ["sql-to-excel", "sql-tools"],
  ["url-list-statistics-analyzer", "url-tools"],
  ["xml-to-excel", "xml-tools"],
];

/** The report's keys and record-table columns; colour swatches and crack times are drawn by their own views. */
function headingKeys(data: Record<string, unknown>): string[] {
  return Object.entries(data)
    .filter(([key]) => key !== "swatches")
    .flatMap(([key, value]) => {
      const record = Array.isArray(value) && value[0] && typeof value[0] === "object" && !Array.isArray(value[0]);
      return record && !/(rows|preview|crackTimes|swatches)$/i.test(key) ? [key, ...Object.keys(value[0] as object)] : [key];
    });
}

describe("report headings in Khmer", () => {
  it.each(TOOLS)(
    "%s",
    async (slug, category, options) => {
      const engines = (await loadCategoryEngines(category)) as unknown as Record<string, (input: unknown) => unknown>;
      const sample = (await loadFamilySamples(slug, false))[0];
      const result = (await engines[slug]({ ...options, text: sample?.text ?? "", options: { ...sample?.options, ...options } })) as Record<
        string,
        unknown
      >;
      const data = (result.summary ?? result) as Record<string, unknown>;
      const missing = headingKeys(data).filter((key) => !TERMS.has(key) && !KHMER.test(reportHeading(kh, key)));
      expect([...new Set(missing)]).toEqual([]);
    },
    400_000,
  );

  it("translates the sentences the report views show", () => {
    for (const text of [
      "15% of 200",
      "change from 15 to 200",
      "ssh-ed25519 key pair created",
      "PBKDF2-HMAC-SHA256, 600,000 iterations",
      "Online, throttled (100 per hour)",
      "2.89e+15 years",
      "8,022 years",
    ])
      expect(engineText(kh, text), text).toMatch(KHMER);
    expect(engineText(kh, "200 increased by 15%")).toContain("200");
    expect(engineText(kh, "my own text")).toBe("my own text");
    for (const line of ["Valid JSON", "Invalid JSON", "Type: object", "Depth: 2"]) expect(reportLineText(kh, line), line).toMatch(KHMER);
    expect(reportLineText(kh, '1: {"a": }')).toBe('1: {"a": }');
  });
});

describe("connection string safety notice", () => {
  it("is Khmer and keeps the placeholder the visitor has to replace", () => {
    const shown = engineText(
      kh,
      "Passwords use <PASSWORD> placeholder. Connection strings are never stored in browser history or share links.",
    );
    expect(shown).toMatch(KHMER);
    expect(shown).toContain("<PASSWORD>");
    expect(shown).not.toContain("never stored");
  });
});
