import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { I18nPreviewScope } from "@/context/i18n-provider";
import { buildReportTool } from "@/tools/client";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { YAML_TOOLS } from "@/tools/client/yaml";
import { inferShape } from "../../lib/infer";
import type { LayoutProps } from "../../lib/types";
import { getToolScreen } from "../../registry";
import "./index";
import { excelYamlInput } from "./excel-input";
import { enrichYamlField, enrichYamlShape, YAML_FIELD_LABELS } from "./labels";
import { YamlEditorLayout } from "./panels";
import { YamlResult } from "./results";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

vi.mock("../../layouts/editor-output", () => ({
  EditorOutputLayout: (props: LayoutProps) => <>{props.screen?.panels?.inputNotice?.(props)}</>,
}));

function propsFor(slug: string, values: LayoutProps["session"]["values"] = {}): LayoutProps {
  const tool = YAML_TOOLS[slug];
  const detail = {
    tool: { slug, name: slug },
    definition: {
      options: tool.options.map((field) => ({
        ...field,
        label: field.name,
        ...(field.values ? { options: field.values.map((value) => ({ value, label: value, labelKh: value })) } : {}),
      })),
      files: tool.files,
    },
  } as unknown as LayoutProps["detail"];
  const engine = buildReportTool(slug, tool.run);
  const registration = getToolScreen(slug);
  return {
    detail,
    engine,
    screen: registration,
    shape: inferShape(detail, engine, registration),
    session: {
      values,
      files: [],
      inputText: () => "",
      setFiles: vi.fn(),
      setText: vi.fn(),
      setValues: vi.fn(),
    } as unknown as LayoutProps["session"],
    runner: { running: false, output: null } as LayoutProps["runner"],
    previewMode: false,
    examples: [],
    onSample: null,
    applyExample: vi.fn(),
  };
}

it("keeps all 142 YAML-owned tool fields reachable, exposes primary controls, and leaves linked converters to their owners", () => {
  for (const slug of CLIENT_CATEGORY_SLUGS["yaml-tools"]) {
    const spec = YAML_TOOLS[slug];
    const { shape, screen: registration } = propsFor(slug);
    expect(registration, slug).toBeDefined();
    const inputs =
      shape.layout === "form-result" ? shape.formFields : shape.inputs.flatMap((input) => (input.kind === "field" ? [input.field] : []));
    expect([...inputs, ...shape.inlineFields, ...shape.optionFields].map(({ name }) => name).sort(), slug).toEqual(
      spec.options.map(({ name }) => name).sort(),
    );
    for (const option of spec.options) {
      expect(YAML_FIELD_LABELS[option.name], `${slug}.${option.name}`).toBeDefined();
    }
  }
  for (const linked of ["yaml-to-json", "json-to-yaml", "yaml-to-xml", "xml-to-yaml"]) {
    expect(getToolScreen(linked)?.Layout, linked).not.toBe(YamlEditorLayout);
  }
  expect(propsFor("yaml-path-tester").shape.inlineFields.map(({ name }) => name)).toEqual(["path"]);
  expect(propsFor("yaml-anchor-and-alias-editor").shape.inlineFields.map(({ name }) => name)).toEqual(["anchor", "replacement"]);
  expect(propsFor("yaml-indentation-fixer").shape.inlineFields.map(({ name }) => name)).toEqual(["indent"]);
  expect(propsFor("docker-compose-analyzer").shape.inlineFields.map(({ name }) => name)).toEqual(["interpolate"]);
  expect(propsFor("yaml-to-typescript").shape.inlineFields.map(({ name }) => name)).toEqual(["rootName"]);
  expect(propsFor("yaml-to-sql").shape.inlineFields.map(({ name }) => name)).toEqual(["table"]);
  expect(propsFor("excel-to-yaml").shape.inlineFields.map(({ name }) => name)).toEqual(["sheet", "header"]);
  expect(propsFor("yaml-sample-data-generator").shape.inputLanguage).toBe("json");
  expect(propsFor("yaml-to-toml").shape.outputLanguage).toBe("code");
});

it("enriches YAML fields with concise bilingual labels, help text and localized select choices", () => {
  const csvSource = enrichYamlField({ name: "source", type: "textarea", label: "Input text." }, "csv-to-yaml");
  expect(csvSource.label).toBe("CSV input");
  expect(csvSource.labelKh).toBe("ទិន្នន័យ CSV");
  expect(csvSource.help).toContain("Input text");

  const mergeShape = enrichYamlShape(propsFor("yaml-merge").shape, "yaml-merge");
  const strategy = mergeShape.inlineFields.find((f) => f.name === "strategy");
  expect(strategy?.label).toBe("Merge strategy");
  expect(strategy?.labelKh).toBe("វិធីសាស្ត្របញ្ចូល");
  expect(strategy?.options?.find((o) => o.value === "by-key")?.label).toBe("Merge arrays by key");

  const refShape = enrichYamlShape(propsFor("yaml-syntax-reference").shape, "yaml-syntax-reference");
  expect(refShape.formFields[0]?.label).toBe("Search terms");
  expect(refShape.formFields[0]?.labelKh).toBe("ពាក្យស្វែងរក");
});

it("loads the advanced editor example without leaving hidden text to override edits", async () => {
  const props = propsFor("yaml-formatter");
  let text = "qty: 1";
  props.examples = [
    { label: "Basic example", text: "" },
    { label: "Advanced example", text },
  ];
  props.session.setText = (next) => {
    text = next;
  };
  render(<YamlEditorLayout {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "Advanced example" }));
  expect(props.applyExample).toHaveBeenCalledWith(1);
  const out = await props.engine.run({ text, options: { source: "qty: 2" } });
  expect(out.text).toBe("qty: 2\n");
});

it("loads the advanced workbook and uses the second sheet without consuming the first row as a header", async () => {
  const props = propsFor("excel-to-yaml");
  render(excelYamlInput(props));
  fireEvent.click(screen.getByRole("button", { name: "Advanced example" }));
  await waitFor(() => expect(props.session.setValues).toHaveBeenCalledWith({ sheet: 2, header: false }));
  const files = vi.mocked(props.session.setFiles).mock.calls[0][0];
  const out = await props.engine.run({ text: "", files, options: { sheet: 2, header: false } });
  expect(out.text).toBe("- column_1: A01\n  column_2: 2\n- column_1: B02\n  column_2: 3\n");
});

it("shows a successful no-change result for equivalent YAML inputs", async () => {
  const props = propsFor("yaml-diff-checker");
  const out = await props.engine.run({ text: "count: 2", options: { other: "{ count: 2 }" } });
  expect(out.text).toBe("");
  render(<YamlResult {...props} runner={{ ...props.runner, output: out }} />);
  expect(screen.getByRole("status")).toHaveTextContent("The YAML inputs contain the same data.");
});

it("shows a Khmer no-match message when the requested YAML path is absent", async () => {
  const props = propsFor("yaml-path-tester");
  const out = await props.engine.run({ text: "items: [tea]", options: { path: "$.missing" } });
  expect(out.json).toEqual({ count: 0, documents: [{ document: 1, matches: [] }] });
  render(
    <I18nPreviewScope locale="kh">
      <YamlResult {...props} runner={{ ...props.runner, output: out }} />
    </I18nPreviewScope>,
  );
  expect(screen.getByRole("status")).toHaveTextContent("រកមិនឃើញថ្នាំង YAML តាមផ្លូវនេះទេ។");
});

it("keeps the first CSV row in the table body when header is disabled", async () => {
  const props = propsFor("yaml-to-csv", { header: false });
  const out = await props.engine.run({ text: "- sku: A01\n  qty: 2\n- sku: B02\n  qty: 3\n", options: { header: false } });
  render(<YamlResult {...props} runner={{ ...props.runner, output: out }} />);
  expect(screen.getByRole("columnheader", { name: "Column 1" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "A01" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "B02" })).toBeInTheDocument();
});

it("renders readable YAML reference cards and an explicit empty state when search finds nothing", async () => {
  const props = propsFor("yaml-syntax-reference");
  const found = await props.engine.run({ text: "", options: { search: "mapping" } });
  const { rerender } = render(<YamlResult {...props} runner={{ ...props.runner, output: found }} />);
  expect(screen.getByText(/Matching entries:/)).toBeInTheDocument();

  const empty = await props.engine.run({ text: "", options: { search: "zzznomatch999" } });
  rerender(<YamlResult {...props} runner={{ ...props.runner, output: empty }} />);
  expect(screen.getByRole("status")).toHaveTextContent("No reference entries match your search.");
});

it("renders per-document previews for yaml-splitter and match lists for yaml-value-extractor", async () => {
  const splitProps = propsFor("yaml-splitter");
  const splitOut = await splitProps.engine.run({ text: "---\na: 1\n---\nb: 2\n", options: {} });
  const { unmount } = render(<YamlResult {...splitProps} runner={{ ...splitProps.runner, output: splitOut }} />);
  expect(screen.getByText("Total documents: 2")).toBeInTheDocument();
  unmount();

  const valueProps = propsFor("yaml-value-extractor");
  const valueOut = await valueProps.engine.run({ text: "items: [tea, rice]\n", options: { path: "$.items[*]" } });
  render(<YamlResult {...valueProps} runner={{ ...valueProps.runner, output: valueOut }} />);
  expect(screen.getByText("Matches: 2")).toBeInTheDocument();
});
