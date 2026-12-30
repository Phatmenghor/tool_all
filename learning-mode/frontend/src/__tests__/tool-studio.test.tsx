import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { GuideTab } from "@/components/admin/tool-studio/guide-tab";
import { FaqTab } from "@/components/admin/tool-studio/faq-tab";
import { TextTab } from "@/components/admin/tool-studio/text-tab";
import { moved, toKey } from "@/components/admin/tool-studio/studio-common";
import { RichTextEditor } from "@/components/shared/editor/rich-text-editor";
import type { AdminFaq, AdminSection } from "@/features/categories/categories.model";

const api = vi.hoisted(() => ({
  saveSection: vi.fn(async () => ({})),
  deleteSection: vi.fn(async () => ({})),
  reorderSections: vi.fn(async () => ({})),
  saveFaq: vi.fn(async () => ({})),
  deleteFaq: vi.fn(async () => ({})),
  reorderFaqs: vi.fn(async () => ({})),
  saveTranslations: vi.fn(async () => ({})),
}));
vi.mock("@/components/admin/tool-studio/studio-common", async (orig) => ({
  ...(await orig<typeof import("@/components/admin/tool-studio/studio-common")>()),
  studioApi: api,
}));
vi.mock("@/components/shared/common/show-toast", () => ({ showToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const sections: AdminSection[] = [
  {
    id: "s1",
    sectionKey: "how_to_use",
    sectionType: "STEPS",
    titleEn: "How to use",
    titleKh: "របៀបប្រើ",
    bodyHtmlEn: "<ol><li>One</li></ol>",
    sortOrder: 1,
    visible: true,
  },
  { id: "s2", sectionKey: "about", sectionType: "HTML", titleEn: "About", bodyHtmlEn: "<p>About text</p>", sortOrder: 2, visible: false },
];
const faqs: AdminFaq[] = [
  { id: "f1", questionEn: "Q1?", answerHtmlEn: "<p>A1</p>", sortOrder: 1, active: true },
  { id: "f2", questionEn: "Q2?", answerHtmlEn: "<p>A2</p>", sortOrder: 2, active: false },
];

describe("studio helpers", () => {
  it("moves items and builds keys", () => {
    expect(moved([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(moved([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(toKey("Good to know!")).toBe("good_to_know");
  });
});

describe("Admin Tool Studio managers", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists sections, filters by search, reorders, and toggles visibility", async () => {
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

    fireEvent.change(screen.getByLabelText("Search sections..."), { target: { value: "About" } });
    expect(screen.queryByText("How to use")).toBeNull();
    expect(screen.getByText("About")).toBeInTheDocument();
  });

  it("opens EntityFormModal for sections with top visibility select, numeric sort order, and no sectionKey or checkbox", async () => {
    render(<GuideTab toolId="T" sections={[]} onChanged={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Add section/ }));
    const modal = screen.getByTestId("app-modal");
    expect(modal).toBeInTheDocument();
    expect(screen.queryByLabelText(/Section key/i)).toBeNull();
    expect(modal.querySelectorAll('[role="checkbox"], input[type="checkbox"]').length).toBe(0);
    expect(screen.getByRole("combobox", { name: "Visible to customers" })).toBeInTheDocument();

    const sortInput = screen.getByLabelText("Sort order") as HTMLInputElement;
    expect(sortInput.type).toBe("number");
    fireEvent.change(sortInput, { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText(/Title \(English\)/), { target: { value: "Good to know" } });
    fireEvent.click(screen.getByRole("button", { name: "Create section" }));

    await waitFor(() =>
      expect(api.saveSection).toHaveBeenCalledWith(
        "T",
        expect.objectContaining({ titleEn: "Good to know", sectionKey: "good_to_know", sortOrder: 4, visible: true }),
      ),
    );
  });

  it("lists FAQs, filters by search, reorders, and opens EntityFormModal with top status select and numeric sort order", async () => {
    render(<FaqTab toolId="T" faqs={faqs} onChanged={vi.fn()} />);
    fireEvent.click(screen.getAllByLabelText("Move up")[1]);
    await waitFor(() => expect(api.reorderFaqs).toHaveBeenCalledWith("T", ["f2", "f1"]));
    fireEvent.click(screen.getByLabelText("Deactivate"));
    await waitFor(() => expect(api.saveFaq).toHaveBeenCalledWith("T", expect.objectContaining({ id: "f1", active: false })));

    fireEvent.change(screen.getByLabelText("Search FAQs..."), { target: { value: "Q2" } });
    expect(screen.queryByText("Q1?")).toBeNull();
    expect(screen.getByText("Q2?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Add FAQ/ }));
    const modal = screen.getByTestId("app-modal");
    expect(modal).toBeInTheDocument();
    expect(modal.querySelectorAll('[role="checkbox"], input[type="checkbox"]').length).toBe(0);
    expect(screen.getByRole("combobox", { name: "Shown to customers" })).toBeInTheDocument();
    const sortInput = screen.getByLabelText("Sort order") as HTMLInputElement;
    expect(sortInput.type).toBe("number");
  }, 60_000);

  it("saves clean EN/KH header (name, shortDescription, seoTitle, seoDescription) and category settings", async () => {
    const onSaveGeneral = vi.fn(async () => {});
    const onChanged = vi.fn();
    render(
      <TextTab
        toolId="T"
        translations={{
          en: { name: "JSON Formatter", shortDescription: "Beautify JSON.", seoTitle: "JSON SEO", seoDescription: "JSON Desc" },
          kh: {},
        }}
        general={{ subcategoryId: "s1", groupId: "", slug: "json-formatter", status: "READY" }}
        tree={[
          { id: "c1", name: "Dev Tools", slug: "dev-tools", children: [{ id: "s1", name: "JSON", slug: "json", children: [] }] } as never,
        ]}
        onSaveGeneral={onSaveGeneral}
        onChanged={onChanged}
      />,
    );
    fireEvent.change(screen.getByLabelText("Name · Khmer"), { target: { value: "កម្មវិធីរៀបចំ JSON" } });
    fireEvent.change(screen.getByLabelText("Short description · Khmer"), { target: { value: "រៀបចំ JSON ស្អាត" } });
    fireEvent.change(screen.getByLabelText("SEO title · Khmer"), { target: { value: "រៀបចំ JSON SEO" } });
    fireEvent.change(screen.getByLabelText("SEO description · Khmer"), { target: { value: "ពិពណ៌នា SEO" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(api.saveTranslations).toHaveBeenCalledWith("T", {
        en: { name: "JSON Formatter", shortDescription: "Beautify JSON.", seoTitle: "JSON SEO", seoDescription: "JSON Desc" },
        kh: { name: "កម្មវិធីរៀបចំ JSON", shortDescription: "រៀបចំ JSON ស្អាត", seoTitle: "រៀបចំ JSON SEO", seoDescription: "ពិពណ៌នា SEO" },
      }),
    );
    expect(onSaveGeneral).not.toHaveBeenCalled();
    expect(onChanged).toHaveBeenCalled();
  });
});

describe("RichTextEditor", () => {
  it("renders the clean formatting toolbar and toggles the HTML source view", async () => {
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
  it("TextTab, GuideTab modal, and FaqTab modal render zero native selects", () => {
    const text = render(
      <TextTab
        toolId="T"
        translations={{ en: { name: "T" }, kh: {} }}
        general={{ subcategoryId: "s1", groupId: "", slug: "t", status: "READY" }}
        tree={[{ id: "c1", name: "Cat", slug: "cat", children: [{ id: "s1", name: "Sub", slug: "sub", children: [] }] } as never]}
        onSaveGeneral={async () => {}}
        onChanged={vi.fn()}
      />,
    );
    expect(text.container.querySelectorAll('select:not([aria-hidden="true"])').length).toBe(0);
    text.unmount();

    const guide = render(<GuideTab toolId="T" sections={[]} onChanged={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Add section/ }));
    expect(document.body.querySelectorAll('select:not([aria-hidden="true"])').length).toBe(0);
    guide.unmount();

    const faq = render(<FaqTab toolId="T" faqs={[]} onChanged={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Add FAQ/ }));
    expect(document.body.querySelectorAll('select:not([aria-hidden="true"])').length).toBe(0);
    faq.unmount();
  });
});
