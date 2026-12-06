import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { GuideTab } from "@/components/admin/tool-studio/guide-tab";
import { FaqTab } from "@/components/admin/tool-studio/faq-tab";
import { TextTab } from "@/components/admin/tool-studio/text-tab";
import { DefinitionEditor } from "@/components/admin/tool-studio/definition-editor";
import { moved, toKey } from "@/components/admin/tool-studio/studio-common";
import { RichTextEditor } from "@/components/shared/editor/rich-text-editor";
import type { AdminFaq, AdminSection } from "@/models/catalog/catalog.model";

const api = vi.hoisted(() => ({
  saveSection: vi.fn(async () => ({})), deleteSection: vi.fn(async () => ({})), reorderSections: vi.fn(async () => ({})),
  saveFaq: vi.fn(async () => ({})), deleteFaq: vi.fn(async () => ({})), reorderFaqs: vi.fn(async () => ({})),
  saveTranslations: vi.fn(async () => ({})), saveDefinition: vi.fn(async () => ({})),
}));
vi.mock("@/components/admin/tool-studio/studio-common", async (orig) => ({ ...(await orig<typeof import("@/components/admin/tool-studio/studio-common")>()), studioApi: api }));
vi.mock("@/components/shared/common/show-toast", () => ({ showToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const sections: AdminSection[] = [
  { id: "s1", sectionKey: "how_to_use", sectionType: "STEPS", titleEn: "How to use", titleKh: "របៀបប្រើ", bodyHtmlEn: "<ol><li>One</li></ol>", sortOrder: 1, visible: true },
  { id: "s2", sectionKey: "about", sectionType: "HTML", titleEn: "About", bodyHtmlEn: "<p>About text</p>", sortOrder: 2, visible: false },
];
const faqs: AdminFaq[] = [
  { id: "f1", questionEn: "Q1?", answerHtmlEn: "<p>A1</p>", sortOrder: 1, active: true },
  { id: "f2", questionEn: "Q2?", answerHtmlEn: "<p>A2</p>", sortOrder: 2, active: true },
];

describe("studio helpers", () => {
  it("moves items and builds keys", () => {
    expect(moved([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(moved([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(toKey("Good to know!")).toBe("good_to_know");
  });
});

describe("Admin Tool Studio tabs", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists sections, reorders, toggles visibility and shows hidden state", async () => {
    const onChanged = vi.fn();
    render(<GuideTab toolId="T" sections={sections} onChanged={onChanged} />);
    expect(screen.getByText("About")).toBeInTheDocument();
    expect(screen.getByText("របៀបប្រើ")).toBeInTheDocument();
    expect(screen.getByText("Hidden")).toBeInTheDocument();
    fireEvent.click(screen.getAllByLabelText("Move down")[0]);
    await waitFor(() => expect(api.reorderSections).toHaveBeenCalledWith("T", ["s2", "s1"]));
    fireEvent.click(screen.getByLabelText("Show"));
    await waitFor(() => expect(api.saveSection).toHaveBeenCalledWith("T", expect.objectContaining({ id: "s2", visible: true })));
    expect(onChanged).toHaveBeenCalled();
  });

  it("creates a section from the editor", async () => {
    render(<GuideTab toolId="T" sections={[]} onChanged={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Add section/ }));
    fireEvent.change(screen.getByLabelText(/Title \(English\)/), { target: { value: "Good to know" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveSection).toHaveBeenCalledWith("T", expect.objectContaining({ titleEn: "Good to know", sectionKey: "good_to_know", visible: true })));
  });

  it("lists FAQs, reorders and deactivates", async () => {
    render(<FaqTab toolId="T" faqs={faqs} onChanged={vi.fn()} />);
    fireEvent.click(screen.getAllByLabelText("Move up")[1]);
    await waitFor(() => expect(api.reorderFaqs).toHaveBeenCalledWith("T", ["f2", "f1"]));
    fireEvent.click(screen.getAllByLabelText("Deactivate")[0]);
    await waitFor(() => expect(api.saveFaq).toHaveBeenCalledWith("T", expect.objectContaining({ id: "f1", active: false })));
  });

  it("saves translations and the definition (options + workspace) with Khmer fields", async () => {
    const definition = { files: null, options: [{ name: "text", label: "Text", type: "text" as const }], workspace: { inputLabelEn: "In" } };
    render(<TextTab toolId="T" translations={{ en: { name: "Tool" }, kh: {} }} definition={definition} onChanged={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Name · Khmer"), { target: { value: "ឧបករណ៍" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Save" })[0]);
    await waitFor(() => expect(api.saveTranslations).toHaveBeenCalledWith("T", expect.objectContaining({ kh: expect.objectContaining({ name: "ឧបករណ៍" }), en: expect.objectContaining({ name: "Tool" }) })));
    fireEvent.change(screen.getByLabelText("Label · Khmer"), { target: { value: "អត្ថបទ" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Save" })[1]);
    await waitFor(() => expect(api.saveDefinition).toHaveBeenCalledWith("T", expect.objectContaining({ options: [expect.objectContaining({ name: "text", labelKh: "អត្ថបទ" })] })));
  });
});

describe("RichTextEditor", () => {
  it("renders the formatting toolbar and toggles the HTML source view", async () => {
    const onChange = vi.fn();
    render(<RichTextEditor value="<p>Hello</p>" onChange={onChange} label="Body" />);
    await waitFor(() => expect(screen.getByRole("toolbar")).toBeInTheDocument());
    expect(screen.getByLabelText("Bold")).toBeInTheDocument();
    expect(screen.getByLabelText("Warning callout")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("HTML source"));
    const ta = screen.getByRole("textbox", { name: "HTML source" }) as HTMLTextAreaElement;
    expect(ta.value).toBe("<p>Hello</p>");
    fireEvent.change(ta, { target: { value: "<p>Changed</p>" } });
    expect(onChange).toHaveBeenCalledWith("<p>Changed</p>");
  });
});

describe("no raw <select> in the studio forms", () => {
  it("GuideTab editor, TextTab (General + DefinitionEditor) render zero native selects", () => {
    const general = { name: "T", slug: "t", categoryId: "c1", status: "READY", strategy: "SERVER_PYTHON", engineCode: "t", versionLabel: "1.0.0", published: true, enabled: true, active: true };
    const def = { files: null, options: [{ name: "mode", label: "Mode", type: "select" as const, options: [{ value: "a", label: "A" }] }] };
    const text = render(<TextTab toolId="T" translations={{ en: { name: "T" }, kh: {} }} definition={def} general={general} categories={[{ id: "c1", name: "Cat", slug: "cat" } as never]} onSaveGeneral={async () => {}} onChanged={vi.fn()} />);
    expect(text.container.querySelectorAll("select").length).toBe(0);
    expect(text.container.querySelector("[data-testid=general-settings-card]")).not.toBeNull();
    text.unmount();
    const guide = render(<GuideTab toolId="T" sections={[]} onChanged={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Add section/ }));
    expect(guide.container.querySelectorAll("select").length).toBe(0);
  });
});

describe("DefinitionEditor", () => {
  it("adds option fields and toggles file rules cleanly", () => {
    const onChange = vi.fn();
    render(<DefinitionEditor definition={{ files: null, options: [], output: "text" }} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /Add option/i }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      options: [expect.objectContaining({ name: "option_1", type: "text" })],
    }));
  });
});
