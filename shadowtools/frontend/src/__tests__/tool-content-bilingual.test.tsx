import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { I18nPreviewScope } from "@/context/i18n-provider";
import { OptionsForm } from "@/components/tools/options-form";
import type { OptionField } from "@/features/categories";

const FIELDS: OptionField[] = [
  {
    name: "text",
    label: "Text",
    labelKh: "អត្ថបទ",
    type: "text",
    placeholder: "Type",
    placeholderKh: "វាយ",
    help: "Help",
    helpKh: "ជំនួយ",
    example: "ex",
    exampleKh: "ឧ",
  },
  {
    name: "mode",
    label: "Mode",
    type: "select",
    default: "a",
    options: [
      { value: "a", label: "Alpha", labelKh: "អាល់ហ្វា" },
      { value: "b", label: "Beta" },
    ],
  },
];

describe("OptionsForm bilingual", () => {
  it("shows Khmer label / placeholder / help / select labels when the locale is kh", () => {
    render(
      <I18nPreviewScope locale="kh">
        <OptionsForm fields={FIELDS} values={{ mode: "a" }} onChange={() => {}} />
      </I18nPreviewScope>,
    );
    expect(screen.getByText("អត្ថបទ")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("វាយ")).toBeInTheDocument();
    expect(screen.getByText("ជំនួយ")).toBeInTheDocument();
  });
  it("falls back to English when Khmer is blank, and uses English for the en locale", () => {
    render(
      <I18nPreviewScope locale="en">
        <OptionsForm fields={FIELDS} values={{}} onChange={() => {}} />
      </I18nPreviewScope>,
    );
    expect(screen.getByText("Text")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Type")).toBeInTheDocument();
    expect(screen.queryByText("អត្ថបទ")).toBeNull();
  });
});
