import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { copyText } from "@/components/shared/common/copy-text";
import { COLOR_TOOLS } from "@/tools/client/color";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { inferShape } from "../../lib/infer";
import type { LayoutProps } from "../../lib/types";
import { getToolScreen } from "../../registry";
import { ColorOutput } from "./output";
import "./index";

vi.mock("@/context/i18n-provider", () => ({
  useOptionalI18n: () => ({ locale: "en", t: (key: string) => key }),
}));
vi.mock("@/components/shared/common/copy-text", () => ({ copyText: vi.fn() }));
vi.mock("@/components/tools/key-value-report", () => ({
  KeyValueReport: ({ data }: { data: unknown }) => <output>{JSON.stringify(data)}</output>,
}));
vi.mock("../../panels/result-pane", () => ({
  ResultPane: ({ renderReport, runner }: LayoutProps & { renderReport: (data: unknown) => React.ReactNode }) => (
    <>{renderReport(runner.output?.json)}</>
  ),
}));

function shapeFor(slug: string) {
  const spec = COLOR_TOOLS[slug];
  const options = (spec?.options ?? []).map((field) => ({
    ...field,
    label: field.name,
    options: field.options?.map((choice) => ({ ...choice, label: choice.label ?? choice.value })),
  }));
  const detail = { tool: { slug }, definition: { options, files: spec?.files } } as LayoutProps["detail"];
  return inferShape(detail, { hideTextInput: true }, getToolScreen(slug));
}

describe("Color workspace", () => {
  it("keeps uploads, pasted palette text and every declared option reachable", () => {
    for (const slug of CLIENT_CATEGORY_SLUGS["color-tools"]) {
      const spec = COLOR_TOOLS[slug];
      expect(getToolScreen(slug), slug).toBeDefined();
      if (!spec) continue;
      const shape = shapeFor(slug);
      expect(shape.layout, slug).toBe(spec.files ? "file-batch" : "form-result");
      expect(shape.files?.accept, slug).toEqual(spec.files?.accept);
      expect(shape.live, slug).toBe(false);
      const fields = [...shape.formFields, ...shape.inlineFields, ...shape.optionFields];
      expect(fields.map((field) => field.name).sort(), slug).toEqual(spec.options.map((field) => field.name).sort());
      if (spec.files)
        expect(
          shape.inlineFields.map((field) => field.name),
          slug,
        ).toEqual(spec.options.map((field) => field.name));
    }
    expect(shapeFor("color-picker").formFields.map((field) => field.name)).toEqual(["color"]);
  });

  it("pages all reported swatches and copies the exact value from the second page", () => {
    const items = Array.from({ length: 36 }, () => ({ hex: "#112233" }));
    const props = {
      runner: {
        output: {
          json: {
            swatches: [...items, { hex: "#12345678", label: "Transparent accent" }],
            previewCss: "linear-gradient(#112233, #12345678)",
            count: 37,
          },
        },
      },
    } as unknown as LayoutProps;
    render(<ColorOutput {...props} />);
    expect(screen.getByRole("img", { name: "colorTools.views.preview" })).toBeVisible();
    expect(screen.queryByText("#12345678")).toBeNull();
    expect(screen.getByText('{"count":37}')).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "common.next" }));
    const swatch = screen.getByRole("button", { name: "colorTools.actions.copy #12345678 (Transparent accent)" });
    fireEvent.click(swatch);
    expect(copyText).toHaveBeenCalledWith("#12345678", { announce: true });
    expect(screen.getByRole("button", { name: "common.next" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "common.previous" }));
    expect(screen.getAllByText("#112233")).toHaveLength(36);
  });
});
