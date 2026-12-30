import { describe, expect, it } from "vitest";
import type { OptionField, ToolDetail } from "@/features/categories";
import { inferShape, languagesFor, SMALL_FORM } from "../lib/infer";
import { changedFields, optionSummary, rememberable } from "../lib/options";
import { decodeShare, encodeShare, SHARE_MAX_CHARS } from "../lib/share";
import { isSensitiveTool } from "../lib/sensitive";
import { jsonErrorLine, lineDiff, toTable, tryParseJson } from "../lib/json-views";
import { isLiveTool } from "../lib/run-policy";
import { sendTargetsFor, stashHandoff, takeHandoff } from "../lib/send-to";
import { getToolScreen, registerCategoryScreen, registerToolScreen, usesWorkspace, clearScreensForTests } from "../registry";

const sel = (name: string, def: string, values = ["a", "b"]): OptionField => ({
  name,
  label: name,
  type: "select",
  default: def,
  options: values.map((v) => ({ value: v, label: v })),
});
const detail = (slug: string, categorySlug: string, options: OptionField[], files: ToolDetail["definition"]["files"] = null): ToolDetail =>
  ({
    tool: {
      id: "1",
      code: "c",
      name: slug,
      slug,
      categorySlug,
      categoryName: categorySlug,
      status: "READY",
      usable: true,
      engineCode: slug,
      strategy: "CLIENT_SIDE",
    },
    definition: { files, options },
    canonicalUrl: "",
    version: "1",
    related: [],
  }) as ToolDetail;

describe("inferShape", () => {
  it("text in, text out becomes editor-output with language guessed from the slug", () => {
    const shape = inferShape(
      detail("json-to-typescript", "json-tools", [
        { name: "input", label: "JSON", type: "textarea", required: true },
        sel("kind", "interface"),
      ]),
      { hideTextInput: true },
    );
    expect(shape.layout).toBe("editor-output");
    expect(shape.inputs.map((i) => i.id)).toEqual(["field:input"]);
    expect(shape.inputLanguage).toBe("json");
    expect(shape.outputLanguage).toBe("typescript");
    expect(shape.live).toBe(true);
    expect(shape.optionFields.map((f) => f.name)).toEqual(["kind"]);
  });
  it("an engine with a text box gets the main text input", () => {
    const shape = inferShape(detail("word-char-byte-counter", "developer-tools", []), {});
    expect(shape.layout).toBe("editor-output");
    expect(shape.inputs).toEqual([{ id: "text", kind: "text" }]);
  });
  it("numbers only becomes form-result and a small form keeps every field", () => {
    const fields: OptionField[] = [sel("mode", "a"), { name: "valueA", label: "A", type: "number", required: true }];
    const shape = inferShape(detail("percentage-calculator", "calculator-tools", fields), { hideTextInput: true });
    expect(shape.layout).toBe("form-result");
    expect(shape.formFields.map((f) => f.name)).toEqual(["mode", "valueA"]);
    expect(shape.optionFields).toHaveLength(0);
    expect(shape.live).toBe(false);
  });
  it("a larger form tucks settings into the popover", () => {
    const fields: OptionField[] = [
      { name: "x", label: "x", type: "number", required: true },
      ...Array.from({ length: SMALL_FORM }, (_, i) => sel(`s${i}`, "a")),
    ];
    const shape = inferShape(detail("big-calc", "calculator-tools", fields), { hideTextInput: true });
    expect(shape.formFields.map((f) => f.name)).toEqual(["x"]);
    expect(shape.optionFields).toHaveLength(SMALL_FORM);
  });
  it("a generator of only selects uses them as its form", () => {
    const shape = inferShape(detail("uuid-generator", "developer-tools", [sel("version", "v4")]), { hideTextInput: true });
    expect(shape.layout).toBe("form-result");
    expect(shape.formFields).toHaveLength(1);
    expect(shape.regenerate).toBe(true);
  });
  it("files become file-batch, and required options stay inline", () => {
    const shape = inferShape(
      detail("compress-image", "image-tools", [{ name: "target", label: "t", type: "text", required: true }, sel("format", "png")], {
        label: "Images",
        accept: ["image/*"],
        min: 1,
        max: 5,
      }),
      {},
    );
    expect(shape.layout).toBe("file-batch");
    expect(shape.files?.max).toBe(5);
    expect(shape.inlineFields.map((f) => f.name)).toEqual(["target"]);
    expect(shape.optionFields.map((f) => f.name)).toEqual(["format"]);
    expect(shape.live).toBe(false);
  });
  it("a screen can pick the layout and the basic options", () => {
    const shape = inferShape(
      detail("x", "json-tools", [sel("a", "a"), sel("b", "a")]),
      { hideTextInput: true },
      { layout: "form-result", basicOptions: ["b"] },
    );
    expect(shape.layout).toBe("form-result");
    expect(shape.basicNames).toEqual(["b"]);
  });
});

describe("languagesFor", () => {
  it("reads from-to slugs", () => {
    expect(languagesFor("csv-to-json")).toEqual({ input: "csv", output: "json" });
    expect(languagesFor("json5-to-json").input).toBe("code");
    expect(languagesFor("sql-formatter")).toEqual({ input: "sql", output: "sql" });
    expect(languagesFor("word-counter")).toEqual({ input: "text", output: "text" });
  });
});

describe("run policy", () => {
  it("is live for cheap categories, not for calculators or files", () => {
    expect(isLiveTool({ slug: "x", engineCode: "x", categorySlug: "json-tools", hasFiles: false })).toBe(true);
    expect(isLiveTool({ slug: "x", engineCode: "x", categorySlug: "calculator-tools", hasFiles: false })).toBe(false);
    expect(isLiveTool({ slug: "x", engineCode: "x", categorySlug: "json-tools", hasFiles: true })).toBe(false);
    expect(isLiveTool({ slug: "x", engineCode: "x", categorySlug: "image-tools", hasFiles: true, liveRun: true })).toBe(true);
  });
});

describe("options helpers", () => {
  const fields = [
    sel("kind", "interface", ["interface", "type"]),
    { name: "rootName", label: "Root", type: "text", default: "Root" } as OptionField,
    { name: "pw", label: "Pw", type: "password" } as OptionField,
  ];
  it("empty counts as default and changes are detected", () => {
    expect(changedFields(fields, { kind: "interface", rootName: "" })).toHaveLength(0);
    expect(changedFields(fields, { kind: "type" }).map((f) => f.name)).toEqual(["kind"]);
  });
  it("summaries show the changed options first", () => {
    expect(optionSummary(fields, { kind: "type" }, "en")).toEqual(["type"]);
  });
  it("never shows a secret value in the summary line", () => {
    const line = optionSummary(fields, { pw: "my-secret-token" }, "en").join(" ");
    expect(line).toContain("Pw");
    expect(line).not.toContain("my-secret-token");
  });
  it("never remembers secrets or defaults", () => {
    expect(rememberable(fields, { kind: "type", rootName: "Root", pw: "secret" })).toEqual({ kind: "type" });
  });
});

describe("share links", () => {
  const fields = [
    sel("kind", "interface", ["interface", "type"]),
    { name: "pw", label: "p", type: "password" } as OptionField,
    { name: "input", label: "i", type: "textarea" } as OptionField,
  ];
  it("round trips options and small inputs, skipping secrets and textarea values", () => {
    const { param } = encodeShare(fields, { kind: "type", pw: "x", input: "big" }, { "field:input": '{"a":1}' }, { allowInputs: true });
    const back = decodeShare(param, fields, ["field:input"]);
    expect(back.values).toEqual({ kind: "type" });
    expect(back.inputs).toEqual({ "field:input": '{"a":1}' });
  });
  it("drops inputs when too long and when not allowed", () => {
    const big = "x".repeat(SHARE_MAX_CHARS * 2);
    expect(encodeShare(fields, { kind: "type" }, { "field:input": big }, { allowInputs: true }).inputsDropped).toBe(true);
    const none = encodeShare(fields, {}, { "field:input": "hello" }, { allowInputs: false });
    expect(decodeShare(none.param, fields, ["field:input"]).inputs).toEqual({});
  });
  it("ignores garbage and values that are not valid choices", () => {
    expect(decodeShare("not-base64!!", fields, [])).toEqual({ values: {}, inputs: {} });
    const { param } = encodeShare([sel("kind", "a", ["a", "zzz"])], { kind: "zzz" }, {}, { allowInputs: false });
    expect(decodeShare(param, fields, []).values).toEqual({});
  });
});

describe("sensitive tools", () => {
  it("flags security tools and secret-like slugs", () => {
    expect(isSensitiveTool("password-generator", "developer-tools")).toBe(true);
    expect(isSensitiveTool("anything", "security-privacy-tools")).toBe(true);
    expect(isSensitiveTool("json-formatter", "json-tools")).toBe(false);
    // after the category migration the old security category is a subcategory of a top category
    expect(isSensitiveTool("anything", "files-data", "security-privacy")).toBe(true);
    expect(isSensitiveTool("anything", "developer-tools", "security-tools")).toBe(true);
    expect(isSensitiveTool("aes-gcm-text-encryptor", "files-data", "archive-tools")).toBe(true);
    expect(isSensitiveTool("json-formatter", "developer-tools", "json-tools")).toBe(false);
  });
});

describe("json views", () => {
  it("parses, locates errors, tables and diffs", () => {
    expect(tryParseJson('{"a":1}').ok).toBe(true);
    expect(tryParseJson("hello").ok).toBe(false);
    expect(jsonErrorLine('{\n"a": 1,\n}')?.line).toBeGreaterThan(0);
    expect(jsonErrorLine('{"a":1}')).toBeNull();
    expect(
      toTable([
        { a: 1, b: "x" },
        { a: 2, c: null },
      ])?.columns,
    ).toEqual(["a", "b", "c"]);
    expect(toTable([1, 2])).toBeNull();
    const d = lineDiff("a\nb", "a\nc");
    expect(d?.map((l) => l.type)).toEqual(["same", "del", "add"]);
    expect(lineDiff("x\n".repeat(2000), "y")).toBeNull();
  });
});

describe("send to another tool", () => {
  it("offers compatible tools, never the current one, and hands the text over once", () => {
    expect(sendTargetsFor("json", "json-formatter").some((t) => t.slug === "json-formatter")).toBe(false);
    expect(sendTargetsFor("json", "x").length).toBeGreaterThan(0);
    expect(stashHandoff("json-to-yaml", "{}")).toBe(true);
    expect(takeHandoff("other")).toBeNull();
    expect(takeHandoff("json-to-yaml")).toBe("{}");
    expect(takeHandoff("json-to-yaml")).toBeNull();
  });
});

describe("screen registry", () => {
  it("merges category defaults with a tool's own screen", () => {
    clearScreensForTests();
    registerCategoryScreen("c", { layout: "editor-output", basicOptions: ["a"] });
    registerToolScreen("t", { basicOptions: ["b"], legacy: true });
    const s = getToolScreen("t", "c");
    expect(s?.layout).toBe("editor-output");
    expect(s?.basicOptions).toEqual(["b"]);
    expect(usesWorkspace("t", "c")).toBe(false);
    expect(usesWorkspace("other", "c")).toBe(true);
    expect(getToolScreen("none", "none")).toBeUndefined();
    clearScreensForTests();
  });
});
