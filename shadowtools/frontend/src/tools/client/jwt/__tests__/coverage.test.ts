/* The registry covers exactly the manifest: no missing, extra or duplicate slugs. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { JWT_TOOLS } from "../index";
import { isSensitiveTool } from "@/workspace/lib/sensitive";
import { getToolScreen } from "@/workspace/registry";
import "@/workspace/screens/jwt";

const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "../../docs/jwt-tools-manifest.json"), "utf8")) as {
  tools: { slug: string }[];
};

describe("JWT manifest coverage", () => {
  const slugs = manifest.tools.map((t) => t.slug);
  it("manifest has 251 unique slugs", () => {
    expect(slugs).toHaveLength(251);
    expect(new Set(slugs).size).toBe(251);
  });
  it("every manifest slug has an engine", () => {
    expect(slugs.filter((s) => !(s in JWT_TOOLS))).toEqual([]);
  });
  it("only the two Encoding-linked extras lack a manifest entry", () => {
    expect(Object.keys(JWT_TOOLS).filter((s) => !slugs.includes(s))).toEqual(["jwt-encoder-decoder", "jws-inspector"]);
  });
  it("registers local form screens and disables storage regardless of primary category", () => {
    for (const slug of Object.keys(JWT_TOOLS)) {
      expect(getToolScreen(slug)?.layout, slug).toBe("form-result");
      expect(isSensitiveTool(slug), slug).toBe(true);
    }
  });
});
