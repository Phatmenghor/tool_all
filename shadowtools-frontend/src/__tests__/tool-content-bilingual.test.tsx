import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { I18nPreviewScope } from "@/context/i18n-provider";
import { OptionsForm, validateOptions } from "@/components/tools/options-form";
import { ClientToolWorkspace } from "@/components/tools/client-tool-workspace";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import accountReducer from "@/redux/features/account/store/slice/account-slice";
import type { OptionField, ToolDetail } from "@/types/catalog";

vi.mock("@/tools/registry", () => ({
  loadClientTool: vi.fn(async () => ({ run: async () => ({ text: "" }), examples: [{ label: "Engine example", text: "engine" }], inputLabel: "Engine label", inputPlaceholder: "Engine placeholder" })),
}));

const FIELDS: OptionField[] = [
  { name: "text", label: "Text", labelKh: "អត្ថបទ", type: "text", placeholder: "Type", placeholderKh: "វាយ", help: "Help", helpKh: "ជំនួយ", example: "ex", exampleKh: "ឧ" },
  { name: "mode", label: "Mode", type: "select", default: "a", options: [{ value: "a", label: "Alpha", labelKh: "អាល់ហ្វា" }, { value: "b", label: "Beta" }] },
];

describe("OptionsForm bilingual", () => {
  it("shows Khmer label / placeholder / help / select labels when the locale is kh", () => {
    render(<I18nPreviewScope locale="kh"><OptionsForm fields={FIELDS} values={{ mode: "a" }} onChange={() => {}} /></I18nPreviewScope>);
    expect(screen.getByText("អត្ថបទ")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("វាយ")).toBeInTheDocument();
    expect(screen.getByText("ជំនួយ")).toBeInTheDocument();
  });
  it("falls back to English when Khmer is blank, and uses English for the en locale", () => {
    render(<I18nPreviewScope locale="en"><OptionsForm fields={FIELDS} values={{}} onChange={() => {}} /></I18nPreviewScope>);
    expect(screen.getByText("Text")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Type")).toBeInTheDocument();
    expect(screen.queryByText("អត្ថបទ")).toBeNull();
  });
  it("validates required options using Khmer labelKh when locale is kh", () => {
    expect(validateOptions([{ name: "text", label: "Text", labelKh: "អត្ថបទ", type: "text", required: true }], {}, "kh")).toBe("អត្ថបទ is required");
    expect(validateOptions([{ name: "text", label: "Text", labelKh: "អត្ថបទ", type: "text", required: true }], {}, "en")).toBe("Text is required");
  });
});

const detail = (slug: string, workspace?: ToolDetail["definition"]["workspace"]): ToolDetail =>
  ({
    tool: { id: slug, slug, name: slug, strategy: "CLIENT_JS", engineCode: slug, status: "IMPLEMENTED" },
    definition: { files: null, options: [], workspace },
    related: [],
  }) as unknown as ToolDetail;

describe("ClientToolWorkspace database-first copy", () => {
  beforeEach(() => vi.clearAllMocks());
  const ws = {
    inputLabelEn: "DB label", inputLabelKh: "ស្លាក DB", inputPlaceholderEn: "DB placeholder", inputPlaceholderKh: "ជំនួស DB",
    examples: [{ label: "DB example", labelKh: "ឧទាហរណ៍ DB", text: "from db" }],
  };
  it("uses definition.workspace in English, then Khmer, before the engine strings", async () => {
    const { unmount } = render(<I18nPreviewScope locale="en"><ClientToolWorkspace detail={detail("t1", ws)} /></I18nPreviewScope>);
    await waitFor(() => expect(screen.getByLabelText("DB label")).toBeInTheDocument());
    expect(screen.getByPlaceholderText("DB placeholder")).toBeInTheDocument();
    expect(screen.getByText("DB example")).toBeInTheDocument();
    expect(screen.queryByText("Engine example")).toBeNull();
    unmount();
    render(<I18nPreviewScope locale="kh"><ClientToolWorkspace detail={detail("t1", ws)} /></I18nPreviewScope>);
    await waitFor(() => expect(screen.getByLabelText("ស្លាក DB")).toBeInTheDocument());
    expect(screen.getByPlaceholderText("ជំនួស DB")).toBeInTheDocument();
    expect(screen.getByText("ឧទាហរណ៍ DB")).toBeInTheDocument();
  });
  it("falls back to the engine strings when the database has none, and resets state when the slug changes", async () => {
    const { rerender } = render(<I18nPreviewScope locale="en"><ClientToolWorkspace detail={detail("a")} /></I18nPreviewScope>);
    await waitFor(() => expect(screen.getByLabelText("Engine label")).toBeInTheDocument());
    const box = screen.getByLabelText("Engine label") as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "typed" } });
    expect(box.value).toBe("typed");
    rerender(<I18nPreviewScope locale="en"><ClientToolWorkspace detail={detail("b")} /></I18nPreviewScope>);
    await waitFor(() => expect((screen.getByLabelText("Engine label") as HTMLTextAreaElement).value).toBe(""));
  });

  it("loads Khmer example textKh and Khmer file labels when locale is kh", async () => {
    const khWs = {
      examples: [{ label: "Sample", labelKh: "គំរូ", text: "EN sample", textKh: "KH sample" }],
    };
    render(<I18nPreviewScope locale="kh"><ClientToolWorkspace detail={detail("t-kh", khWs)} /></I18nPreviewScope>);
    await waitFor(() => expect(screen.getByText("គំរូ")).toBeInTheDocument());
    fireEvent.click(screen.getByText("គំរូ"));
    expect((screen.getByLabelText("Engine label") as HTMLTextAreaElement).value).toBe("KH sample");

    const fileDetail = {
      tool: { id: "f1", code: "f1", slug: "jpg-to-png", name: "JPG to PNG", categorySlug: "image", categoryName: "Image", strategy: "SERVER_PYTHON", status: "READY", usable: true },
      definition: { files: { label: "JPG images", labelKh: "រូបភាព JPG", accept: [".jpg"], min: 1, max: 5 }, extraFile: { name: "wm", label: "Logo", labelKh: "ឡូហ្គោ", accept: [".png"], required: false }, options: [], output: "png" },
      canonicalUrl: "/jpg-to-png", version: "1.0.0", related: [],
    } as unknown as ToolDetail;
    const store = configureStore({ reducer: { account: accountReducer }, preloadedState: { account: { limits: null, favorites: [], favoritesLoaded: false, history: null, isHistoryLoading: true } } });
    render(<Provider store={store}><I18nPreviewScope locale="kh"><ToolWorkspace detail={fileDetail} previewMode /></I18nPreviewScope></Provider>);
    expect(screen.getByText("ឡូហ្គោ")).toBeInTheDocument();
  });
});
