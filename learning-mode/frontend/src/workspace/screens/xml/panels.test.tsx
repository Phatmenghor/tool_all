/* Tests for XML workspace screens, bilingual labels, examples, notices, Excel input and specialized result views. */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import type { OptionField } from "@/features/categories";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { XML_TOOLS } from "@/tools/client/xml";
import { xmlFields } from "@/tools/docs/xml/copy";
import { inferShape } from "../../lib/infer";
import type { LayoutProps } from "../../lib/types";
import type { ResultPane } from "../../panels/result-pane";
import { getToolScreen } from "../../registry";
import "./index";
import { XML_FIELD_LABELS, enrichXmlField, enrichXmlShape } from "./labels";
import { XmlEditorLayout, XmlFileLayout, XmlFormLayout, XmlResultPane, resolveXmlOutputLanguage } from "./panels";
import {
  SoapTesterOutput,
  XmlDiffOutput,
  XmlReferenceOutput,
  XmlSecurityOutput,
  XmlSplitterOutput,
  XmlTreeOutput,
  XPathOutput,
} from "./results";
import { XmlTableOutput } from "./table";

vi.mock("../../layouts/editor-output", () => ({
  EditorOutputLayout: (props: LayoutProps) => (
    <div data-testid="mock-editor-layout">
      {props.onSample && (
        <button type="button" onClick={props.onSample}>
          Sample
        </button>
      )}
      {props.screen?.panels?.inputNotice?.(props)}
    </div>
  ),
}));

vi.mock("../../layouts/form-result", () => ({
  FormResultLayout: (props: LayoutProps) => (
    <div data-testid="mock-form-layout">
      {props.examples.map((ex, i) => (
        <button key={ex.label} type="button" onClick={() => props.applyExample(i)}>
          {ex.label}
        </button>
      ))}
      {props.shape.formFields.map((f) => (
        <span key={f.name} data-field={f.name} data-label={f.label} data-label-kh={f.labelKh} data-help={f.help} data-help-kh={f.helpKh} />
      ))}
    </div>
  ),
}));

vi.mock("../../layouts/file-batch", () => ({
  FileBatchLayout: (props: LayoutProps) => (
    <div data-testid="mock-file-layout">
      {props.screen?.panels?.input?.(props)}
      {props.screen?.panels?.output?.(props)}
    </div>
  ),
}));

vi.mock("@/components/tools/file-dropzone", () => ({
  FileDropzone: ({ maxFileMb, accept }: { maxFileMb?: number; accept: string[] }) => (
    <div data-testid="mock-dropzone" data-max-mb={String(maxFileMb ?? "")} data-accept={accept.join(",")} />
  ),
}));

vi.mock("@/components/tools/options-form", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/tools/options-form")>()),
  OptionsForm: ({ fields }: { fields: OptionField[] }) => (
    <div data-testid="mock-options-form">
      {fields.map((f) => (
        <span key={f.name} data-field={f.name} data-label={f.label} data-label-kh={f.labelKh} data-type={f.type} />
      ))}
    </div>
  ),
}));

vi.mock("../../panels/result-pane", () => ({
  ResultPane: (props: ComponentProps<typeof ResultPane>) => (
    <div
      data-testid="mock-result-pane"
      data-lang={props.shape.outputLanguage}
      data-input-lang={props.shape.inputLanguage}
      data-default-view={props.defaultView ?? ""}
    >
      {props.extraViews?.map((view) => (
        <section key={view.id} data-testid={`extra-view-${view.id}`}>
          {view.render()}
        </section>
      ))}
      {props.renderReport && props.runner.output?.json && (
        <section data-testid="custom-report">{props.renderReport(props.runner.output.json)}</section>
      )}
    </div>
  ),
}));

const khmerRe = /[\u1780-\u17ff]/;

function detailFor(slug: string): LayoutProps["detail"] {
  const tool = XML_TOOLS[slug];
  const options = tool.options.map((opt) => ({
    ...opt,
    label: xmlFields[opt.name]?.en ?? opt.name,
    labelKh: xmlFields[opt.name]?.kh ?? opt.name,
  }));
  return {
    tool: { slug, name: slug, categorySlug: "xml-tools" },
    definition: { options, files: tool.files ?? null },
    presetOptions: null,
  } as unknown as LayoutProps["detail"];
}

function shapeFor(slug: string) {
  return inferShape(detailFor(slug), { hideTextInput: true }, getToolScreen(slug));
}

describe("XML workspace registrations", () => {
  it("registers all 104 XML tools with reachable fields, manual Run and valid inline/language overrides", () => {
    const slugs = CLIENT_CATEGORY_SLUGS["xml-tools"];
    expect(slugs).toHaveLength(104);
    for (const slug of slugs) {
      const tool = XML_TOOLS[slug];
      expect(tool, slug).toBeDefined();
      const reg = getToolScreen(slug);
      expect(reg, slug).toBeDefined();
      const optionNames = new Set(tool.options.map((field) => field.name));
      for (const name of reg?.inlineOptions ?? []) {
        expect(optionNames.has(name), `${slug} inlineOption ${name}`).toBe(true);
      }
      for (const name of Object.keys(reg?.fieldLanguages ?? {})) {
        expect(optionNames.has(name), `${slug} fieldLanguage ${name}`).toBe(true);
      }
      const shape = shapeFor(slug);
      const expectedLayout = slug === "excel-to-xml" ? "file-batch" : slug.endsWith("-reference") ? "form-result" : "editor-output";
      expect(shape.layout, slug).toBe(expectedLayout);
      expect(shape.live, `${slug} live`).toBe(false);
      expect(shape.regenerate, `${slug} regenerate`).toBe(false);
      const primary =
        shape.layout === "form-result"
          ? shape.formFields
          : [...shape.inputs.flatMap((input) => (input.kind === "field" ? [input.field] : [])), ...shape.inlineFields];
      expect([...primary, ...shape.optionFields].map((field) => field.name).sort(), slug).toEqual(
        tool.options.map((field) => field.name).sort(),
      );
    }
  });

  it("surfaces core controls inline and assigns accurate code/report languages", () => {
    expect(shapeFor("xml-attribute-editor").inlineFields.map((f) => f.name)).toEqual(["element", "attribute", "value"]);
    expect(shapeFor("xml-search-and-replace").inlineFields.map((f) => f.name)).toEqual(["search", "value"]);
    expect(shapeFor("xml-namespace-editor").inlineFields.map((f) => f.name)).toEqual(["prefix", "namespace"]);
    expect(shapeFor("xml-sensitive-data-masking").inlineFields.map((f) => f.name)).toEqual(["names", "value"]);
    expect(shapeFor("xml-digital-signature-generator").inlineFields.map((f) => f.name)).toEqual(["privateKey", "signatureAlgorithm"]);
    expect(shapeFor("soap-api-tester").inlineFields.map((f) => f.name)).toEqual(["endpoint"]);
    expect(shapeFor("wsdl-generator").inlineFields.map((f) => f.name)).toEqual(["operation", "service", "endpoint"]);
    expect(shapeFor("excel-to-xml").inlineFields.map((f) => f.name)).toEqual(["root", "row"]);

    expect(shapeFor("xml-to-java").outputLanguage).toBe("code");
    expect(shapeFor("xml-to-python").outputLanguage).toBe("code");
    expect(shapeFor("xml-to-toml").outputLanguage).toBe("code");
    expect(shapeFor("toml-to-xml").inputLanguage).toBe("code");
    expect(shapeFor("xpath-generator").outputLanguage).toBe("text");
    expect(shapeFor("xml-validator").outputLanguage).toBe("json");
    expect(shapeFor("xml-syntax-reference").outputLanguage).toBe("json");
  });
});

describe("XML bilingual field enrichment", () => {
  it("provides concise EN and Khmer labels for every option name across all 104 XML engines", () => {
    const names = new Set(Object.values(XML_TOOLS).flatMap((tool) => tool.options.map((opt) => opt.name)));
    for (const name of names) {
      const pair = XML_FIELD_LABELS[name];
      expect(pair, `missing XML_FIELD_LABELS entry for ${name}`).toBeDefined();
      expect(pair[0].trim().length, `empty EN label for ${name}`).toBeGreaterThan(0);
      expect(pair[0].length, `label too verbose for ${name}`).toBeLessThanOrEqual(32);
      expect(pair[1], `missing Khmer label for ${name}`).toMatch(khmerRe);
    }
  });

  it("overrides context-specific labels/help and upgrades soapVersion and signatureAlgorithm to select controls", () => {
    const refSearch = enrichXmlField({ name: "search", type: "text", label: "Literal text...", labelKh: "..." }, "xml-syntax-reference");
    expect(refSearch.label).toBe("Search terms");
    expect(refSearch.labelKh).toMatch(khmerRe);
    expect(refSearch.help).toMatch(/Filter entries/i);
    expect(refSearch.helpKh).toMatch(khmerRe);

    const replaceValue = enrichXmlField({ name: "value", type: "text", label: "Text...", labelKh: "..." }, "xml-search-and-replace");
    expect(replaceValue.label).toBe("Replace with");

    const soapVer = enrichXmlField({ name: "soapVersion", type: "text", label: "SOAP...", default: "1.2" }, "soap-request-generator");
    expect(soapVer.type).toBe("select");
    expect(soapVer.options?.map((o) => o.value)).toEqual(["1.2", "1.1"]);

    const sigAlgo = enrichXmlField(
      { name: "signatureAlgorithm", type: "text", label: "Use rsa...", default: "rsa" },
      "xml-digital-signature-generator",
    );
    expect(sigAlgo.type).toBe("select");
    expect(sigAlgo.options?.map((o) => o.value)).toEqual(["rsa", "ecdsa"]);

    const enrichedShape = enrichXmlShape(shapeFor("xml-formatter"), "xml-formatter");
    const indent = enrichedShape.optionFields.find((f) => f.name === "indent");
    expect(indent?.label).toBe("Indent spaces");
    expect(indent?.help).toMatch(/spaces/i);
  });
});

describe("XML layouts and specialized output views", () => {
  it("exposes Basic and Advanced examples, profile button and info notices above XML editors while hiding duplicate Sample", () => {
    const setText = vi.fn();
    const setValues = vi.fn();
    const baseProps = {
      detail: detailFor("xquery-tester"),
      shape: shapeFor("xquery-tester"),
      session: { text: "", setText, values: {}, setValues },
      runner: { running: false },
      examples: [],
      onSample: vi.fn(),
      applyExample: vi.fn(),
    } as unknown as LayoutProps;

    const { rerender } = render(<XmlEditorLayout {...baseProps} />);
    expect(screen.queryByRole("button", { name: "Sample" })).toBeNull();
    expect(screen.getByTestId("xml-profile-trigger")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Basic example" }));
    expect(setText).toHaveBeenCalledWith("");
    expect(setValues).toHaveBeenCalledWith(expect.objectContaining({ source: expect.stringContaining("<order>") }));

    rerender(<XmlEditorLayout {...baseProps} detail={detailFor("soap-api-tester")} shape={shapeFor("soap-api-tester")} />);
    expect(screen.getByTestId("xml-info-notice")).toHaveAttribute("role", "note");
  });

  it("enriches reference form search labels and wires Basic/Advanced examples", () => {
    const setText = vi.fn();
    const setValues = vi.fn();
    const props = {
      detail: detailFor("xml-syntax-reference"),
      shape: shapeFor("xml-syntax-reference"),
      session: { text: "", setText, values: {}, setValues },
      runner: { running: false },
      examples: [],
      onSample: null,
      applyExample: vi.fn(),
    } as unknown as LayoutProps;

    render(<XmlFormLayout {...props} />);
    const field = screen.getByTestId("mock-form-layout").querySelector('[data-field="search"]');
    expect(field).toHaveAttribute("data-label", "Search terms");
    fireEvent.click(screen.getByRole("button", { name: "Basic example" }));
    expect(setValues).toHaveBeenCalledWith(expect.objectContaining({ search: "CDATA" }));
    fireEvent.click(screen.getByRole("button", { name: "Advanced example" }));
    expect(setValues).toHaveBeenCalledWith(expect.objectContaining({ search: "Processing instruction" }));
  });

  it("caps Excel to XML file dropzone at 2 MB and routes XML output inline", () => {
    const props = {
      detail: detailFor("excel-to-xml"),
      shape: shapeFor("excel-to-xml"),
      session: { files: [], setFiles: vi.fn(), values: { root: "rows", row: "row" }, setValues: vi.fn() },
      runner: { running: false, output: { text: "<rows/>", file: { name: "result.xml", mime: "application/xml" } } },
      examples: [],
      onSample: null,
      applyExample: vi.fn(),
      previewMode: false,
    } as unknown as LayoutProps;

    render(<XmlFileLayout {...props} />);
    expect(screen.getByTestId("mock-dropzone")).toHaveAttribute("data-max-mb", "2");
    expect(screen.getByTestId("mock-result-pane")).toHaveAttribute("data-lang", "html");
    expect(screen.getByRole("button", { name: "Basic example" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Advanced example" })).toBeInTheDocument();
  });

  it("resolves dynamic output languages and renders tree, matches, diff, reference, table, SOAP, security and splitter views", () => {
    expect(resolveXmlOutputLanguage({ name: "xml-validator.json", mime: "application/json" }, "html")).toBe("json");
    expect(resolveXmlOutputLanguage({ name: "records.csv", mime: "text/csv" }, "html")).toBe("csv");
    expect(resolveXmlOutputLanguage({ name: "records.sql", mime: "application/sql" }, "html")).toBe("sql");
    expect(resolveXmlOutputLanguage({ name: "document.yaml", mime: "text/yaml" }, "html")).toBe("yaml");
    expect(resolveXmlOutputLanguage({ name: "document.toml", mime: "application/toml" }, "html")).toBe("code");
    expect(resolveXmlOutputLanguage({ name: "XmlModel.ts", mime: "text/plain" }, "html")).toBe("typescript");
    expect(resolveXmlOutputLanguage({ name: "XmlModel.java", mime: "text/plain" }, "html")).toBe("code");
    expect(resolveXmlOutputLanguage({ name: "result.xml", mime: "application/xml" }, "text")).toBe("html");

    const { rerender } = render(
      <XmlResultPane
        {...({
          detail: detailFor("xml-validator"),
          shape: shapeFor("xml-validator"),
          runner: { output: { file: { name: "xml-validator.json", mime: "application/json" } } },
        } as unknown as LayoutProps)}
      />,
    );
    expect(screen.getByTestId("mock-result-pane")).toHaveAttribute("data-lang", "json");

    rerender(
      <XmlTreeOutput
        {...({
          detail: detailFor("xml-tree-viewer"),
          shape: shapeFor("xml-tree-viewer"),
          runner: {
            output: {
              json: { name: "o:order", namespace: "urn:orders", attributes: {}, children: [] },
              file: { name: "xml-tree-viewer.json", mime: "application/json" },
            },
          },
        } as unknown as LayoutProps)}
      />,
    );
    expect(screen.getByTestId("extra-view-xml-tree")).toHaveTextContent("{urn:orders}");

    rerender(
      <XPathOutput
        {...({
          detail: detailFor("xquery-tester"),
          shape: shapeFor("xquery-tester"),
          runner: { output: { json: { results: [], count: 0 } } },
        } as unknown as LayoutProps)}
      />,
    );
    expect(screen.getByTestId("xml-matches-empty")).toBeInTheDocument();

    rerender(
      <XmlDiffOutput
        {...({
          detail: detailFor("xml-diff-checker"),
          shape: shapeFor("xml-diff-checker"),
          runner: { output: { text: "<order>\n  <qty>2</qty>\n</order>", meta: { before: "<order>\n  <qty>2</qty>\n</order>" } } },
        } as unknown as LayoutProps)}
      />,
    );
    expect(screen.getByTestId("mock-result-pane")).toHaveAttribute("data-default-view", "xml-diff");
    expect(screen.getByTestId("mock-result-pane")).toHaveAttribute("data-input-lang", "text");
    expect(screen.getByTestId("xml-diff-identical")).toBeInTheDocument();

    rerender(
      <XmlReferenceOutput
        {...({
          detail: detailFor("xml-syntax-reference"),
          shape: shapeFor("xml-syntax-reference"),
          runner: { output: { json: { matches: [{ term: "CDATA", description: "Character data", example: "<![CDATA[a]]>" }] } } },
        } as unknown as LayoutProps)}
      />,
    );
    expect(screen.getByTestId("extra-view-xml-reference")).toHaveTextContent("CDATA");

    rerender(
      <XmlTableOutput
        {...({
          detail: detailFor("xml-to-excel"),
          shape: shapeFor("xml-to-excel"),
          runner: {
            output: {
              json: {
                rows: [
                  ["sku", "qty"],
                  ["A01", "2"],
                ],
              },
            },
          },
        } as unknown as LayoutProps)}
      />,
    );
    expect(screen.getByTestId("mock-result-pane")).toHaveAttribute("data-default-view", "xml-table");

    rerender(
      <SoapTesterOutput
        {...({
          detail: detailFor("soap-api-tester"),
          shape: shapeFor("soap-api-tester"),
          runner: { output: { json: { version: "1.2", fault: false, command: "curl --request POST", note: "CORS" } } },
        } as unknown as LayoutProps)}
      />,
    );
    expect(screen.getByTestId("soap-copy-curl")).toBeInTheDocument();

    rerender(
      <XmlSecurityOutput
        {...({
          detail: detailFor("xml-xxe-risk-analyzer"),
          shape: shapeFor("xml-xxe-risk-analyzer"),
          runner: { output: { json: { indicators: { doctype: true, entityDeclarations: false } } } },
        } as unknown as LayoutProps)}
      />,
    );
    expect(screen.getByTestId("custom-report")).toHaveTextContent("DOCTYPE declaration");

    rerender(
      <XmlSplitterOutput
        {...({
          detail: detailFor("xml-splitter"),
          shape: shapeFor("xml-splitter"),
          runner: { output: { json: { documents: ["<item>Tea</item>", "<item>Rice</item>"] } } },
        } as unknown as LayoutProps)}
      />,
    );
    expect(screen.getByTestId("extra-view-xml-documents")).toHaveTextContent("Document #2");
  });
});
