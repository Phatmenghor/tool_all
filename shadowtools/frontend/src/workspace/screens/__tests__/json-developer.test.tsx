import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import type { OptionField, ToolDetail } from "@/features/categories";
import { loadClientTool } from "@/tools/registry";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import workspaceReducer from "../../state/workspace-slice";
import { ToolWorkspaceHost } from "../../host";
import { inferShape } from "../../lib/infer";
import { getToolScreen } from "../../registry";
import { sendTargetsFor } from "../../lib/send-to";
import { JSON_DEVELOPER_SLUGS } from "../json-developer";
import { ReportLines, lineTone, toBase64 } from "../json-developer-panels";
import "../index";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

interface SeedTool {
  slug: string;
  name: string;
  engineCode?: string;
  definition: { files: ToolDetail["definition"]["files"]; options: OptionField[] };
}
const dir = join(__dirname, "../../../../../backend/seed-history/category");
const load = (file: string): SeedTool[] => JSON.parse(readFileSync(join(dir, `${file}.json`), "utf8"));
const JWT_SLUGS = new Set<string>(CLIENT_CATEGORY_SLUGS["jwt-tools"]);
const API_SLUGS = new Set<string>(CLIENT_CATEGORY_SLUGS["api-tools"]); // json-schema tools moved to API Tools
const FAMILY: { category: "json-tools" | "developer-tools"; tools: SeedTool[] }[] = [
  { category: "json-tools", tools: load("json-tools").filter((t) => !API_SLUGS.has(t.slug)) },
  { category: "developer-tools", tools: load("developer-tools").filter((t) => t.slug !== "free-api" && !JWT_SLUGS.has(t.slug)) },
];
const detailOf = (category: string, t: SeedTool) =>
  ({
    tool: {
      id: t.slug,
      code: t.slug,
      name: t.name,
      slug: t.slug,
      categorySlug: category,
      categoryName: category,
      status: "READY",
      usable: true,
      engineCode: t.engineCode || t.slug,
      strategy: "CLIENT_SIDE",
    },
    definition: t.definition,
    canonicalUrl: "",
    version: "1",
    related: [],
  }) as unknown as ToolDetail;

const all = FAMILY.flatMap((f) => f.tools.map((t) => ({ category: f.category, t })));

describe("json and developer families", () => {
  it("cover every browser slug of both categories (free-api keeps its own page)", () => {
    const seeded = all.map((x) => x.t.slug).sort();
    const wanted = [...CLIENT_CATEGORY_SLUGS["json-tools"], ...CLIENT_CATEGORY_SLUGS["developer-tools"]].sort();
    expect(seeded).toEqual(wanted);
    expect(all.length).toBe(208);
  });

  it("every tool is configured here (or by the platform pilot) with options that exist", () => {
    const configured = new Set([...JSON_DEVELOPER_SLUGS, "json-to-typescript"]);
    for (const { t } of all) expect(configured.has(t.slug), t.slug).toBe(true);
    expect(JSON_DEVELOPER_SLUGS.length).toBe(new Set(JSON_DEVELOPER_SLUGS).size);
  });

  describe.each(all.map((x) => [x.t.slug, x] as const))("%s", (_slug, { category, t }) => {
    const names = new Set(t.definition.options.map((f) => f.name));
    const textareas = new Set(t.definition.options.filter((f) => f.type === "textarea").map((f) => f.name));

    it("resolves a screen and infers a layout", async () => {
      const own = getToolScreen(t.slug, category);
      expect(own).toBeDefined();
      expect(own?.legacy).not.toBe(true);
      const engine = await loadClientTool(t.engineCode || t.slug);
      expect(engine).not.toBeNull();
      const shape = inferShape(detailOf(category, t), engine, own);
      if (t.slug === "excel-to-json") expect(shape.layout).toBe("file-batch");
      else if (shape.inputs.length > 0) expect(shape.layout).toBe("editor-output");
      else expect(shape.layout).toBe("form-result");
      if (category === "json-tools" && t.slug !== "excel-to-json") expect(shape.inputs.length).toBeGreaterThan(0);
      for (const name of own?.basicOptions ?? []) expect(names.has(name), `basic option ${name}`).toBe(true);
      expect((own?.basicOptions ?? []).length).toBeLessThanOrEqual(6);
      for (const name of own?.inlineOptions ?? []) expect(names.has(name) && !textareas.has(name), `inline option ${name}`).toBe(true);
      for (const name of Object.keys(own?.fieldLanguages ?? {})) expect(textareas.has(name), `field language ${name}`).toBe(true);
      // Basic options are shown in the popover, so none may be an input or inline field.
      const popover = new Set(shape.optionFields.map((f) => f.name));
      if (shape.layout === "editor-output")
        for (const name of own?.basicOptions ?? [])
          expect(popover.has(name) || shape.inlineFields.some((f) => f.name === name), name).toBe(true);
    });

    it("its engine runs on its own example input", async () => {
      const opts: Record<string, unknown> = {};
      for (const o of t.definition.options) {
        if (o.default !== undefined) opts[o.name] = o.default;
        if (["textarea", "text", "password"].includes(o.type) && o.example !== undefined) opts[o.name] = o.example;
      }
      const engine = (await loadClientTool(t.engineCode || t.slug))!;
      if (t.slug === "excel-to-json") {
        await expect(Promise.resolve().then(() => engine.run({ text: "", options: opts }))).rejects.toThrow(/Excel/);
        return;
      }
      const out = await engine.run({ text: "", options: opts });
      expect(out.text !== undefined || out.json !== undefined || out.file !== undefined).toBe(true);
      if (out.text !== undefined) expect(out.text.length).toBeGreaterThan(0);
    }, 30000);
  });
});

describe("views and helpers", () => {
  it("colours change and validation lines", () => {
    expect(lineTone("+ $.a: 1", false)).toBe("add");
    expect(lineTone("- $.a: 1", false)).toBe("del");
    expect(lineTone("~ $.a: 1 -> 2", false)).toBe("chg");
    expect(lineTone("! $.a: now required", false)).toBe("chg");
    expect(lineTone("$.id  must be integer", true)).toBe("bad");
    expect(lineTone("$.id  must be integer", false)).toBe("plain");
    render(<ReportLines text={"Invalid: 1 problem found\n\n$.id  must be integer"} />);
    expect(screen.getAllByTestId("report-lines")[0].querySelector('[data-tone="bad"]')).not.toBeNull();
  });
  it("writes bytes as Base64", () => {
    expect(toBase64(new Uint8Array([0x13, 0, 0, 0, 2]))).toBe(btoa("\u0013\u0000\u0000\u0000\u0002"));
    expect(toBase64(new Uint8Array(100000).fill(65)).length).toBe(Math.ceil(100000 / 3) * 4);
  });
  it("offers JSON results to the JSON tools", () => {
    const slugs = sendTargetsFor("json", "json-formatter").map((x) => x.slug);
    for (const s of ["json-viewer", "json-validator", "jsonpath-tester", "json-to-json-schema", "json-diff"]) expect(slugs).toContain(s);
  });
});

const store = () => configureStore({ reducer: { workspace: workspaceReducer } });
const host = (slug: string) => {
  const found = all.find((x) => x.t.slug === slug)!;
  const workspaceStore = store();
  render(
    <Provider store={workspaceStore}>
      <ToolWorkspaceHost detail={detailOf(found.category, found.t)} />
    </Provider>,
  );
  return workspaceStore;
};
afterEach(() => window.localStorage.clear());

describe("tool screens in the workspace", () => {
  it("json-viewer opens on a tree of the input", async () => {
    const workspaceStore = host("json-viewer");
    await waitFor(() => expect(workspaceStore.getState().workspace.hydrated).toBe(true));
    fireEvent.click(screen.getByTestId("input-try-sample"));

    const tree = await screen.findByTestId("tree-view");
    expect(screen.getByTestId("view-tab-input-tree")).toHaveAttribute("aria-selected", "true");
    expect(tree).toHaveTextContent("Example User");
  });

  it("json-diff opens on a coloured change report", async () => {
    host("json-diff");
    fireEvent.click(await screen.findByTestId("input-try-sample"));
    await waitFor(() => expect(screen.getByTestId("report-lines")).toBeInTheDocument(), { timeout: 5000 });
    expect(screen.getByTestId("report-lines").querySelector('[data-tone="add"]')).not.toBeNull();
    expect(screen.getByTestId("report-lines").querySelector('[data-tone="chg"]')).not.toBeNull();
  });

  it("json-table-viewer shows the input list as a table", async () => {
    const workspaceStore = host("json-table-viewer");
    await waitFor(() => expect(workspaceStore.getState().workspace.hydrated).toBe(true));
    fireEvent.click(await screen.findByTestId("input-try-sample"));
    await waitFor(() => expect(screen.getByTestId("table-view")).toBeInTheDocument(), { timeout: 5000 });
    expect(screen.getByTestId("table-view")).toHaveTextContent("Phnom Penh");
  });

  it("shows a scalar JSON value in the tree", async () => {
    const workspaceStore = host("json-tree-viewer");
    await waitFor(() => expect(workspaceStore.getState().workspace.hydrated).toBe(true));
    fireEvent.change(await screen.findByTestId("code-editor-input"), { target: { value: "false" } });
    expect(await screen.findByTestId("tree-view")).toHaveTextContent(/^false$/);
  });

  it("shows the same nested-array search results in the table and raw export", async () => {
    const workspaceStore = host("json-table-viewer");
    await waitFor(() => expect(workspaceStore.getState().workspace.hydrated).toBe(true));
    fireEvent.change(await screen.findByRole("textbox", { name: /search/i }), { target: { value: "[1,2]" } });
    fireEvent.change(await screen.findByTestId("code-editor-input"), {
      target: { value: '[{"name":"match","values":[1,2]},{"name":"skip","values":[3]}]' },
    });
    const table = await screen.findByTestId("table-view");
    expect(table).toHaveTextContent("match");
    expect(table).toHaveTextContent("[1,2]");
    expect(table).not.toHaveTextContent("skip");
    expect(screen.getByTestId("table-rows")).toHaveTextContent("Rows 1-1 of 1");

    fireEvent.click(screen.getByTestId("view-tab-result"));
    const raw = await screen.findByTestId("result-code");
    expect(raw).toHaveTextContent("match");
    expect(raw).toHaveTextContent("[1,2]");
    expect(raw).not.toHaveTextContent("skip");
  });

  it("decodes an uploaded BSON file and accepts explicitly prefixed MessagePack hex", async () => {
    const workspaceStore = host("bson-to-json");
    await waitFor(() => expect(workspaceStore.getState().workspace.hydrated).toBe(true));
    const bson = new Uint8Array([12, 0, 0, 0, 16, 120, 0, 42, 0, 0, 0, 0]);
    const file = new File([bson], "answer.bson");
    Object.defineProperty(file, "arrayBuffer", { value: async () => bson.buffer });
    fireEvent.change(await screen.findByTestId("binary-file-input"), { target: { files: [file] } });
    expect(await screen.findByTestId("result-code")).toHaveTextContent(/"x":\s*42/);

    const engine = (await loadClientTool("messagepack-to-json"))!;
    const hex = await engine.run({ text: "", options: { input: "0x 92 01 02" } });
    expect(JSON.parse(hex.text!)).toEqual([1, 2]);
  });

  it("xml-to-json takes pasted XML (the optional file does not hide the editor)", async () => {
    host("xml-to-json");
    const editor = await screen.findByTestId("code-editor-input");
    fireEvent.change(editor, { target: { value: '<a><b id="1">x</b></a>' } });
    await waitFor(() => expect(screen.getByTestId("result-code")).toHaveTextContent('"b"'), { timeout: 5000 });
  });

  it("bson-to-json keeps a text box and an Open file button", async () => {
    const workspaceStore = host("bson-to-json");
    await waitFor(() => expect(workspaceStore.getState().workspace.hydrated).toBe(true));
    fireEvent.click(await screen.findByTestId("input-try-sample"));
    expect(screen.getByTestId("binary-file-open")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("result-code")).toHaveTextContent("Sok"), { timeout: 5000 });
  });

  it("a query tool keeps its query above the editor", async () => {
    host("jsonpath-tester");
    await screen.findByTestId("code-editor-input");
    expect(screen.getByTestId("inline-fields")).toHaveTextContent(/JSONPath/i);
  });

  it("a second box that is not JSON is not flagged as invalid JSON", async () => {
    host("json-redactor");
    fireEvent.click(await screen.findByTestId("input-try-sample"));
    await waitFor(() => expect(screen.getByTestId("result-code")).toBeInTheDocument(), { timeout: 5000 });
    expect(screen.queryByTestId("status-invalid")).toBeNull();
  });
});
