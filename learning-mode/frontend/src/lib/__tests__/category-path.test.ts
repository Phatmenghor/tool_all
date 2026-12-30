import { describe, expect, it } from "vitest";
import { filterTree, findNode, toolBackPath, toolKind } from "../category-path";
import { TREE } from "@/features/categories/__tests__/fixtures";

describe("toolKind", () => {
  it.each([
    ["Nginx Config Generator", "nginx-config-generator", "generator"],
    ["Location Block Builder", "nginx-location-builder", "generator"],
    ["Security Header Checker", "nginx-security-header-checker", "checker"],
    ["Nginx Config Validator", "nginx-config-validator", "checker"],
    ["Log Analyzer", "nginx-log-analyzer", "analyzer"],
    ["Nginx Config Parser", "nginx-parser", "analyzer"],
    ["Merge PDF", "merge-pdf", "other"],
  ])("%s is a %s", (name, slug, kind) => {
    expect(toolKind({ name, slug })).toBe(kind);
  });
});

describe("toolBackPath", () => {
  it("goes back to the subcategory, never to the group", () => {
    expect(toolBackPath({ path: "developer-tools/nginx-tools/configuration", categorySlug: "developer-tools" })).toBe(
      "developer-tools/nginx-tools",
    );
  });
  it("falls back to subcategory and category slugs", () => {
    expect(toolBackPath({ categorySlug: "a", subcategorySlug: "b" })).toBe("a/b");
    expect(toolBackPath({ categorySlug: "a" })).toBe("a");
  });
});

describe("tree helpers", () => {
  it("finds a node by path", () => {
    expect(findNode(TREE, "developer-tools/nginx-tools/configuration")?.name).toBe("Configuration");
    expect(findNode(TREE, "developer-tools/missing")).toBeUndefined();
  });
  it("keeps matches with their ancestors", () => {
    const hit = filterTree(TREE, "nginx");
    expect(hit.map((c) => c.slug)).toEqual(["developer-tools"]);
    expect(hit[0].children.map((s) => s.slug)).toEqual(["nginx-tools"]);
    expect(filterTree(TREE, "zzz")).toEqual([]);
    expect(filterTree(TREE, "  ")).toHaveLength(2);
  });
});
