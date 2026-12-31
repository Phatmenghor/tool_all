/* Tests for UUID & ID workspace screens, bilingual field labels/help, honesty notices, inline/form options and dynamic output highlighting. */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { OptionField } from "@/features/categories";
import { UUID_TOOLS } from "@/tools/client/uuid";
import { describeOption } from "@/tools/client/uuid/core/fields";
import { inferShape } from "../../lib/infer";
import type { LayoutProps } from "../../lib/types";
import { getToolScreen } from "../../registry";
import "./index";
import { UUID_FIELD_LABELS, enrichUuidField, enrichUuidShape } from "./labels";
import { uuidNoticeFor } from "./notices";
import { UuidEditorLayout, UuidFormLayout, UuidResultPane, resolveUuidOutputLanguage } from "./panels";

vi.mock("../../layouts/editor-output", () => ({
  EditorOutputLayout: (props: LayoutProps) => (
    <div data-testid="mock-editor-layout">
      {props.onSample && <button onClick={props.onSample}>Sample</button>}
      {props.screen?.panels?.inputNotice?.(props)}
    </div>
  ),
}));

vi.mock("../../layouts/form-result", () => ({
  FormResultLayout: (props: LayoutProps) => <div data-testid="mock-form-layout">{props.screen?.panels?.input?.(props)}</div>,
}));

vi.mock("@/components/tools/options-form", () => ({
  OptionsForm: ({ fields }: { fields: OptionField[] }) => (
    <div data-testid="mock-options-form">
      {fields.map((f) => (
        <span key={f.name} data-field={f.name} data-label={f.label} data-label-kh={f.labelKh} data-help={f.help} data-help-kh={f.helpKh} />
      ))}
    </div>
  ),
}));

vi.mock("../../panels/result-pane", () => ({
  ResultPane: ({ shape }: LayoutProps) => <output>{shape.outputLanguage}</output>,
}));

const autoLabel = (name: string) => name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
const khmerRe = /[\u1780-\u17ff]/;

function detailFor(slug: string) {
  const options = UUID_TOOLS[slug].options.map(({ options: choices, desc, ...field }) => {
    const d = describeOption({ ...field, desc }) ?? ["", ""];
    const lbl = autoLabel(field.name);
    return {
      ...field,
      label: lbl,
      labelKh: lbl,
      description: d[0],
      descriptionKh: d[1],
      options: choices?.map(({ value, label }) => ({ value, label: label ?? value, labelKh: label ?? value })),
    };
  });
  return { tool: { slug }, definition: { options, files: null } } as unknown as LayoutProps["detail"];
}

function shapeFor(slug: string) {
  return inferShape(detailFor(slug), { hideTextInput: true }, getToolScreen(slug));
}

describe("UUID workspace registrations", () => {
  it("registers all 280 UUID tools with reachable fields, manual Run and valid screen overrides", () => {
    const entries = Object.entries(UUID_TOOLS);
    expect(entries).toHaveLength(280);
    for (const [slug, tool] of entries) {
      const reg = getToolScreen(slug);
      expect(reg, slug).toBeDefined();
      const optionNames = new Set(tool.options.map((field) => field.name));
      for (const name of reg?.inlineOptions ?? []) {
        expect(optionNames.has(name), `${slug} inlineOption ${name}`).toBe(true);
      }
      if (Array.isArray(reg?.formFields)) {
        for (const name of reg.formFields) {
          expect(optionNames.has(name), `${slug} formField ${name}`).toBe(true);
        }
      }
      const shape = shapeFor(slug);
      expect(shape.layout, slug).toBe(tool.input ? "editor-output" : "form-result");
      expect(shape.live, `${slug} live`).toBe(false);
      expect(shape.regenerate, `${slug} regenerate`).toBe(false);
      const primary =
        shape.layout === "editor-output"
          ? [...shape.inputs.flatMap((input) => (input.kind === "field" ? [input.field] : [])), ...shape.inlineFields]
          : shape.formFields;
      expect([...primary, ...shape.optionFields].map((field) => field.name).sort(), slug).toEqual(
        tool.options.map((field) => field.name).sort(),
      );
    }
  });

  it("surfaces primary controls inline on editor tools and keeps core selects inside larger forms", () => {
    expect(shapeFor("ean-13-generator-validator").inlineFields.map((f) => f.name)).toEqual(["mode", "count"]);
    expect(shapeFor("hashids-encoder-decoder").inlineFields.map((f) => f.name)).toEqual(["mode", "salt"]);
    expect(shapeFor("bulk-id-converter").inlineFields.map((f) => f.name)).toEqual(["operation", "kind", "onInvalid"]);
    expect(shapeFor("uuid-byte-order-converter").inlineFields.map((f) => f.name)).toEqual(["fromOrder", "toOrder"]);
    expect(shapeFor("id-list-splitter").inlineFields.map((f) => f.name)).toEqual(["by", "value"]);
    expect(shapeFor("redis-stream-id-generator").inlineFields.map((f) => f.name)).toEqual(["mode", "key", "count", "format"]);

    expect(shapeFor("uuid-v8-generator").formFields.map((f) => f.name)).toContain("mode");
    expect(shapeFor("snowflake-id-generator").formFields.map((f) => f.name)).toContain("layout");
    expect(shapeFor("database-sequence-generator").formFields.map((f) => f.name)).toContain("dialect");
    expect(shapeFor("integer-id-to-uuid-migration-generator").formFields.map((f) => f.name)).toEqual([
      "dialect",
      "tableName",
      "columnName",
      "newColumn",
      "children",
      "stage",
    ]);
    expect(shapeFor("typescript-uuid-code-generator").formFields.map((f) => f.name)).toContain("runtime");
    expect(shapeFor("spring-data-jpa-uuid-configuration-generator").formFields.map((f) => f.name)).toContain("idStrategy");
  });

  it("sets accurate static output languages for text transforms and non-SQL database tools", () => {
    expect(shapeFor("uuid-duplicate-remover").outputLanguage).toBe("text");
    expect(shapeFor("uuid-sorter").outputLanguage).toBe("text");
    expect(shapeFor("mongodb-objectid-generator").outputLanguage).toBe("text");
    expect(shapeFor("redis-id-generator").outputLanguage).toBe("text");
    expect(shapeFor("redis-stream-id-generator").outputLanguage).toBe("text");
    expect(shapeFor("postgresql-uuid-generator").outputLanguage).toBe("sql");
    expect(shapeFor("uuid-storage-size-calculator").outputLanguage).toBe("json");
  });
});

describe("UUID bilingual labels and field help", () => {
  it("provides EN and Khmer labels for every option name across all 280 UUID tools", () => {
    const names = new Set(Object.values(UUID_TOOLS).flatMap((tool) => tool.options.map((opt) => opt.name)));
    for (const name of names) {
      const pair = UUID_FIELD_LABELS[name];
      expect(pair, `missing UUID_FIELD_LABELS entry for ${name}`).toBeDefined();
      expect(pair[0].trim().length, `empty EN label for ${name}`).toBeGreaterThan(0);
      expect(pair[1], `missing Khmer label for ${name}`).toMatch(khmerRe);
    }
  });

  it("maps legacy description/descriptionKh into help/helpKh and enriches acronym and select choice labels", () => {
    const enriched = enrichUuidShape(shapeFor("uuid-to-sql-binary"));
    const dialect = enriched.inlineFields.find((f) => f.name === "dialect");
    const swapTime = enriched.inlineFields.find((f) => f.name === "swapTime");
    expect(dialect?.label).toBe("SQL dialect");
    expect(dialect?.labelKh).toMatch(khmerRe);
    expect(dialect?.help).toMatch(/SQL dialect/i);
    expect(dialect?.helpKh).toMatch(khmerRe);
    expect(swapTime?.label).toBe("MySQL time swap");
    expect(swapTime?.help).toMatch(/UUID_TO_BIN/);
    expect(swapTime?.helpKh).toMatch(khmerRe);

    const field = enrichUuidField({
      name: "utcOffset",
      type: "select",
      label: "Utc Offset",
      labelKh: "Utc Offset",
      description: "Minutes east of UTC",
      descriptionKh: "នាទីខាងកើត UTC",
      options: [
        { value: "v1-to-v6", label: "v1-to-v6", labelKh: "v1-to-v6" },
        { value: "only-a", label: "only-a", labelKh: "only-a" },
      ],
    });
    expect(field.label).toBe("UTC offset (minutes)");
    expect(field.labelKh).toBe("UTC offset (នាទី)");
    expect(field.help).toBe("Minutes east of UTC");
    expect(field.helpKh).toBe("នាទីខាងកើត UTC");
    expect(field.options?.[0]).toEqual({ value: "v1-to-v6", label: "UUID v1 → v6", labelKh: "UUID v1 → v6" });
    expect(field.options?.[1]).toEqual({ value: "only-a", label: "Only in A", labelKh: "មានតែក្នុង A" });
  });
});

describe("UUID layouts, notices and dynamic result highlighting", () => {
  it("offers localized examples above editors, hides duplicate Sample and shows semantic honesty notices", () => {
    const applyExample = vi.fn();
    const onSample = vi.fn();
    const baseProps = {
      detail: detailFor("ean-13-generator-validator"),
      shape: shapeFor("ean-13-generator-validator"),
      examples: [
        { label: "ឧទាហរណ៍មូលដ្ឋាន", text: "4006381333931" },
        { label: "ឧទាហរណ៍កម្រិតខ្ពស់", text: "", options: { mode: "generate", count: 3 } },
      ],
      runner: { running: false },
      applyExample,
      onSample,
    } as unknown as LayoutProps;

    const { rerender } = render(<UuidEditorLayout {...baseProps} />);
    const notice = screen.getByTestId("uuid-notice");
    expect(notice).toHaveAttribute("role", "note");
    expect(notice).toHaveAttribute("data-tone", "warning");
    fireEvent.click(screen.getByRole("button", { name: baseProps.examples[0].label }));
    fireEvent.click(screen.getByRole("button", { name: baseProps.examples[1].label }));
    expect(applyExample.mock.calls).toEqual([[0], [1]]);
    expect(screen.queryByRole("button", { name: "Sample" })).toBeNull();

    rerender(<UuidEditorLayout {...baseProps} examples={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Sample" }));
    expect(onSample).toHaveBeenCalledOnce();
  });

  it("renders inline honesty notices inside form-result generators and omits them on deterministic tools", () => {
    expect(uuidNoticeFor("uuid-v4-generator")).toEqual({ key: "uuidTools.notices.randomUniqueness", tone: "info" });
    expect(uuidNoticeFor("bulk-id-generator")).toEqual({ key: "uuidTools.notices.randomUniqueness", tone: "info" });
    expect(uuidNoticeFor("mongodb-objectid-generator")).toEqual({ key: "uuidTools.notices.randomUniqueness", tone: "info" });
    expect(uuidNoticeFor("invoice-number-generator")).toEqual({ key: "uuidTools.notices.localSequence", tone: "warning" });
    expect(uuidNoticeFor("uuid-v5-generator")).toBeNull();
    expect(uuidNoticeFor("nil-uuid-generator")).toBeNull();
    expect(uuidNoticeFor("java-uuid-code-generator")).toBeNull();

    const makeFormProps = (slug: string) =>
      ({
        detail: detailFor(slug),
        shape: shapeFor(slug),
        session: { values: {}, setValues: vi.fn() },
        runner: { running: false },
        examples: [],
        onSample: null,
        applyExample: vi.fn(),
      }) as unknown as LayoutProps;

    const { rerender } = render(<UuidFormLayout {...makeFormProps("uuid-v4-generator")} />);
    expect(screen.getByTestId("uuid-notice")).toHaveAttribute("data-tone", "info");
    expect(screen.getByTestId("mock-options-form").querySelector('[data-field="count"]')).toHaveAttribute("data-label-kh", "ចំនួន");

    rerender(<UuidFormLayout {...makeFormProps("invoice-number-generator")} />);
    expect(screen.getByTestId("uuid-notice")).toHaveAttribute("data-tone", "warning");

    rerender(<UuidFormLayout {...makeFormProps("uuid-v5-generator")} />);
    expect(screen.queryByTestId("uuid-notice")).toBeNull();
  });

  it("resolves dynamic result highlighting from emitted MIME type and extension", () => {
    expect(resolveUuidOutputLanguage({ name: "uuids.json", mime: "text/plain" }, "text")).toBe("json");
    expect(resolveUuidOutputLanguage({ name: "ids.ndjson", mime: "application/x-ndjson" }, "text")).toBe("json");
    expect(resolveUuidOutputLanguage({ name: "traces.jsonl", mime: "text/plain" }, "text")).toBe("json");
    expect(resolveUuidOutputLanguage({ name: "uuids.csv", mime: "text/plain" }, "text")).toBe("csv");
    expect(resolveUuidOutputLanguage({ name: "ids.sql", mime: "text/plain" }, "text")).toBe("sql");
    expect(resolveUuidOutputLanguage({ name: "snowflake.ts", mime: "text/plain" }, "code")).toBe("typescript");
    expect(resolveUuidOutputLanguage({ name: "snowflake.py", mime: "text/plain" }, "text")).toBe("code");
    expect(resolveUuidOutputLanguage({ name: "uuids.txt", mime: "text/plain" }, "text")).toBe("text");
    expect(resolveUuidOutputLanguage({ name: "spring-boot-ids.txt", mime: "text/plain" }, "code")).toBe("code");

    const props = {
      shape: shapeFor("uuid-list-generator"),
      runner: { output: { file: { name: "uuids.json", mime: "text/plain" } } },
    } as unknown as LayoutProps;
    const { rerender } = render(<UuidResultPane {...props} />);
    expect(screen.getByRole("status")).toHaveTextContent("json");

    rerender(
      <UuidResultPane
        {...props}
        runner={{ ...props.runner, output: { file: { name: "uuids.csv", mime: "text/csv", content: "uuid\n" } } }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("csv");
  });
});
