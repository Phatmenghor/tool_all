import { render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { SQL_TOOLS } from "@/tools/client/sql";
import { inferShape } from "../../lib/infer";
import type { LayoutProps } from "../../lib/types";
import type { ResultPane } from "../../panels/result-pane";
import { getToolScreen } from "../../registry";
import "./index";
import { SqlEditorLayout } from "./editor";
import { SqlDiffOutput, SqlReferenceOutput, SqlTableOutput } from "./results";

vi.mock("@/context/i18n-provider", () => ({
  useOptionalI18n: () => ({ locale: "kh", t: (key: string) => key }),
}));

vi.mock("../../panels/result-pane", () => ({
  ResultPane: ({ defaultView, extraViews }: ComponentProps<typeof ResultPane>) => (
    <>{extraViews?.find((view) => view.id === defaultView)?.render()}</>
  ),
}));

vi.mock("../../layouts/editor-output", () => ({
  EditorOutputLayout: ({ shape }: LayoutProps) => (
    <ul>
      {shape.inlineFields
        .flatMap((field) => field.options ?? [])
        .map((option) => (
          <li key={option.value}>{option.labelKh}</li>
        ))}
    </ul>
  ),
}));

function shapeFor(slug: string) {
  const { options, files } = SQL_TOOLS[slug];
  const fields = options.map(({ options: choices, ...field }) => ({
    ...field,
    label: field.name,
    options: choices?.map(({ label, value }) => ({ value, label: label ?? value })),
  }));
  const detail = { tool: { slug }, definition: { files, options: fields } } as LayoutProps["detail"];
  return inferShape(detail, { hideTextInput: true }, getToolScreen(slug));
}

function resultProps(slug: string, json: Record<string, unknown>) {
  return {
    detail: { tool: { slug } },
    shape: shapeFor(slug),
    runner: { output: { json, file: { mime: "application/json" } } },
  } as LayoutProps;
}

describe("SQL workspace", () => {
  it("registers each tool and keeps its fields reachable", () => {
    for (const [slug, tool] of Object.entries(SQL_TOOLS)) {
      expect(getToolScreen(slug), slug).toBeDefined();
      const shape = shapeFor(slug);
      expect(shape.live || shape.regenerate, slug).toBe(false);
      const fields =
        shape.layout === "form-result"
          ? shape.formFields
          : [...shape.inlineFields, ...shape.inputs.flatMap((input) => (input.kind === "field" ? [input.field] : []))];
      expect([...fields, ...shape.optionFields].map((field) => field.name).sort(), slug).toEqual(
        tool.options.map((field) => field.name).sort(),
      );
    }
  });

  it("keeps dialect, seed database and exercise choices beside the inputs", () => {
    expect(shapeFor("sql-dialect-converter").inlineFields.map((field) => field.name)).toEqual(["sourceDialect", "targetDialect"]);
    expect(shapeFor("sqlite-playground").inlineFields.map((field) => field.name)).toContain("sampleDatabase");
    expect(shapeFor("sql-practice-exercises").inlineFields.map((field) => field.name)).toContain("exerciseId");
  });

  it("gives seed database and exercise choices meaningful Khmer labels", () => {
    render(
      <>
        <SqlEditorLayout {...resultProps("sqlite-playground", {})} />
        <SqlEditorLayout {...resultProps("sql-practice-exercises", {})} />
      </>,
    );
    expect(screen.getByText("មូលដ្ឋានទិន្នន័យទទេ")).toBeDefined();
    expect(screen.getByText("អតិថិជនដែលគ្មានការបញ្ជាទិញ")).toBeDefined();
  });

  it("renders the destructive warning inside a form generator", () => {
    const slug = "drop-table-generator";
    const props = {
      detail: { tool: { slug } },
      runner: { running: false },
      // Field routing is covered above. Render the notice independently of field widgets.
      shape: { ...shapeFor(slug), formFields: [] },
      session: { values: {}, setValues: vi.fn() },
    } as unknown as LayoutProps;
    render(<>{getToolScreen(slug)?.panels?.input?.(props)}</>);
    expect(screen.getByRole("note").textContent).toBe("sqlTools.notices.destructive");
  });

  it("keeps the table view for an empty result and preserves column headers", () => {
    render(<SqlTableOutput {...resultProps("sqlite-playground", { columns: ["id"], rows: [] })} />);
    expect(screen.getByRole("columnheader", { name: "id" })).toBeDefined();
    expect(screen.getByText("គ្មានជួរដេកត្រូវបានបង្ហាញ។")).toBeDefined();
  });

  it("renders structured cells, SQL NULL and the row cap in the table", () => {
    render(
      <SqlTableOutput
        {...resultProps("sql-query-result-viewer", {
          columns: ["meta", "score"],
          rows: [{ meta: { active: true }, score: null }],
          truncated: true,
        })}
      />,
    );
    expect(screen.getByRole("cell", { name: '{"active":true}' })).toBeDefined();
    expect(screen.getByRole("cell", { name: "NULL" })).toBeDefined();
    expect(screen.getByText("បង្ហាញតែ 1 ជួរដេកដំបូង។")).toBeDefined();
  });

  it("shows a localized empty reference and an identical SQL diff", () => {
    render(
      <>
        <SqlReferenceOutput {...resultProps("sql-syntax-reference", { matches: [] })} />
        <SqlDiffOutput {...resultProps("sql-diff-checker", { diff: "" })} />
      </>,
    );
    expect(screen.getByText("រកមិនឃើញធាតុដែលត្រូវនឹងពាក្យស្វែងរក។")).toBeDefined();
    expect(screen.getByText("អត្ថបទ SQL ទាំងពីរដូចគ្នា។")).toBeDefined();
  });
});
