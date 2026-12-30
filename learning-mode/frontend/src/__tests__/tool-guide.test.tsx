import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { ScrollToTop } from "@/components/site/scroll-to-top";
import { GuideCollapsible } from "@/components/site/guide-collapsible";
import { ToolDetailsSection } from "@/features/categories/components/tool-details-section";
import type { ToolDefinitionJson } from "@/features/categories";

const pdfToWord: ToolDefinitionJson = {
  files: { label: "PDF file", accept: [".pdf"], min: 1, max: 1 },
  options: [{ name: "start_page", label: "First page", type: "number" }],
  output: "docx",
  howTo: ["Upload a text-based PDF."],
  faq: [{ q: "Will the layout be identical?", a: "Simple documents convert well." }],
};

describe("GuideCollapsible", () => {
  it("keeps content in the DOM, toggles aria-expanded and inert", () => {
    render(<GuideCollapsible title="More">Hidden body</GuideCollapsible>);
    const btn = screen.getByRole("button", { name: /More/ });
    expect(btn).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Hidden body")).toBeInTheDocument();
    expect(screen.getByText("Hidden body").closest("[role=region]")).toHaveAttribute("inert");
    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Hidden body").closest("[role=region]")).not.toHaveAttribute("inert");
  });

  it("toggles when clicking directly on the left icon, title, or chevron, and uses min-h-0 clip wrapper for smooth grid collapse", () => {
    render(
      <GuideCollapsible title="Smooth FAQ" icon={<span data-testid="guide-icon">i</span>}>
        Answer content
      </GuideCollapsible>,
    );
    const btn = screen.getByRole("button", { name: /Smooth FAQ/ });
    const icon = screen.getByTestId("guide-icon");
    const title = screen.getByText("Smooth FAQ");
    const chevron = btn.querySelector("svg")!;
    const region = screen.getByText("Answer content").closest("[role=region]")!;

    expect(region).toHaveClass("grid-rows-[0fr]");
    expect(region.firstElementChild).toHaveClass("min-h-0", "overflow-hidden");

    fireEvent.click(icon);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    expect(region).toHaveClass("grid-rows-[1fr]");

    fireEvent.click(chevron);
    expect(btn).toHaveAttribute("aria-expanded", "false");
    expect(region).toHaveClass("grid-rows-[0fr]");

    fireEvent.click(title);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    expect(region).toHaveClass("grid-rows-[1fr]");
  });
});

describe("GuideCollapsible default state", () => {
  it("honours defaultOpen", () => {
    render(
      <GuideCollapsible title="Open one" defaultOpen>
        Body
      </GuideCollapsible>,
    );
    expect(screen.getByRole("button", { name: /Open one/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Body").closest("[role=region]")).not.toHaveAttribute("inert");
  });
});

const sec = (
  o: Partial<import("@/features/categories/components/tool-details-section").ToolSectionItem> & { id: string; sectionKey: string },
) => ({ sectionType: "HTML", titleEn: "T", ...o }) as import("@/features/categories/components/tool-details-section").ToolSectionItem;

const db = {
  sections: [
    sec({
      id: "1",
      sectionKey: "how_to_use",
      sectionType: "STEPS",
      sortOrder: 1,
      titleEn: "How to use",
      titleKh: "របៀបប្រើ",
      bodyHtmlEn: "<ol><li>Upload</li><li>Convert</li></ol>",
      bodyHtmlKh: "<ol><li>ផ្ទុកឡើង</li></ol>",
    }),
    sec({
      id: "2",
      sectionKey: "about",
      sortOrder: 2,
      titleEn: "About PDF to Word",
      titleKh: "អំពី",
      bodyHtmlEn: "<p>About body EN</p>",
      bodyHtmlKh: "<p>About body KH</p>",
    }),
    sec({ id: "3", sectionKey: "tips", sortOrder: 3, titleEn: "Editor tip", bodyHtmlEn: "<p>Hand written tip</p>", bodyHtmlKh: null }),
    sec({ id: "4", sectionKey: "hidden", sortOrder: 4, titleEn: "Secret section", bodyHtmlEn: "<p>x</p>", visible: false }),
    sec({
      id: "5",
      sectionKey: "privacy",
      sectionType: "PRIVACY",
      sortOrder: 5,
      titleEn: "Privacy",
      bodyHtmlEn: "<p>Private EN</p>",
      bodyHtmlKh: "<p>Private KH</p>",
    }),
  ],
  faqs: [
    {
      id: "f1",
      sortOrder: 1,
      questionEn: "Custom question?",
      questionKh: "សំណួរ?",
      answerHtmlEn: "<p>Custom answer</p>",
      answerHtmlKh: "<p>ចម្លើយ</p>",
    },
    { id: "f2", sortOrder: 2, questionEn: "English only?", questionKh: null, answerHtmlEn: "<p>EN answer</p>", answerHtmlKh: null },
    { id: "f3", sortOrder: 3, questionEn: "Inactive question", answerHtmlEn: "<p>no</p>", active: false },
  ],
};

describe("ToolDetailsSection (100% database driven)", () => {
  it("renders sections, FAQs, format pills and privacy from the database, hiding hidden/inactive rows", () => {
    render(<ToolDetailsSection locale="en" definition={pdfToWord} content={db} />);
    expect(screen.getByText("Upload")).toBeInTheDocument();
    expect(screen.getByText("About body EN")).toBeInTheDocument();
    expect(screen.getByText("Editor tip")).toBeInTheDocument();
    expect(screen.queryByText("Secret section")).toBeNull();
    expect(screen.getByText("Private EN")).toBeInTheDocument();
    expect(screen.getByText(".PDF")).toBeInTheDocument();
    expect(screen.getByText(".DOCX")).toBeInTheDocument();
    expect(screen.getByText("Custom question?")).toBeInTheDocument();
    expect(screen.queryByText("Inactive question")).toBeNull();
    expect(screen.getByRole("button", { name: /About PDF to Word/ })).toHaveAttribute("aria-expanded", "true");
    const faqBtn = screen.getByRole("button", { name: /Custom question/ });
    expect(faqBtn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(faqBtn);
    expect(faqBtn).toHaveAttribute("aria-expanded", "true");
  });

  it("shows Khmer copy and falls back to English per field when Khmer is blank", () => {
    render(<ToolDetailsSection locale="kh" definition={pdfToWord} content={db} />);
    expect(screen.getByText("ផ្ទុកឡើង")).toBeInTheDocument();
    expect(screen.getByText("About body KH")).toBeInTheDocument();
    expect(screen.getByText("Private KH")).toBeInTheDocument();
    expect(screen.getByText("សំណួរ?")).toBeInTheDocument();
    expect(screen.getByText("Hand written tip")).toBeInTheDocument(); // KH body null -> EN
    expect(screen.getByText("English only?")).toBeInTheDocument(); // KH question null -> EN
  });

  it("renders nothing when the database has no content and the tool has no formats", () => {
    const { container } = render(
      <ToolDetailsSection locale="en" definition={{ files: null, options: [] }} content={{ sections: [], faqs: [] }} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe("ScrollToTop", () => {
  let scrollTo: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.useFakeTimers();
    scrollTo = vi.fn();
    Object.defineProperty(window, "scrollTo", { value: scrollTo, configurable: true });
    Object.defineProperty(window, "scrollY", { value: 700, configurable: true });
    window.history.replaceState(null, "", "/pdf-to-word");
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("resets to the top on mount and re-checks while the page is still scrolled", () => {
    render(<ScrollToTop />);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: "instant" });
    const first = scrollTo.mock.calls.length;
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(scrollTo.mock.calls.length).toBeGreaterThan(first);
  });

  it("stops re-checking once the user interacts", () => {
    render(<ScrollToTop />);
    const afterMount = scrollTo.mock.calls.length;
    act(() => {
      window.dispatchEvent(new Event("pointerdown"));
      vi.advanceTimersByTime(700);
    });
    expect(scrollTo.mock.calls.length).toBe(afterMount);
  });

  it("does nothing for #hash links", () => {
    window.history.replaceState(null, "", "/pdf-to-word#faq");
    render(<ScrollToTop />);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("leaves Back/Forward scroll restoration alone", () => {
    window.dispatchEvent(new PopStateEvent("popstate"));
    render(<ScrollToTop />);
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
