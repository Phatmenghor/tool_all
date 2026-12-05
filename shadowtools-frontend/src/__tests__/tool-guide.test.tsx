import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { ScrollToTop } from "@/components/site/scroll-to-top";
import { GuideCollapsible } from "@/components/site/guide-collapsible";
import { ToolDetailsSection } from "@/components/site/tool-details-section";
import { buildToolGuide } from "@/lib/tool-guide";
import type { ToolDefinitionJson } from "@/types/catalog";

const pdfToWord: ToolDefinitionJson = {
  files: { label: "PDF file", accept: [".pdf"], min: 1, max: 1 },
  options: [{ name: "start_page", label: "First page", type: "number" }],
  output: "docx",
  howTo: ["Upload a text-based PDF."],
  faq: [{ q: "Will the layout be identical?", a: "Simple documents convert well." }],
};
const tool = { name: "PDF to Word", slug: "pdf-to-word", strategy: "SERVER_PYTHON" };
const merge: ToolDefinitionJson = { files: { label: "PDF files", accept: [".pdf"], min: 2, max: 20 }, options: [], output: "pdf" };

describe("buildToolGuide", () => {
  it("uses the friendly bespoke copy for pdf-to-word (en)", () => {
    const g = buildToolGuide({ tool, definition: pdfToWord, locale: "en" });
    expect(g.steps).toHaveLength(4);
    expect(g.steps.join(" ")).not.toContain("Upload a text-based PDF.");
    expect(g.limits.join(" ")).toMatch(/scanned PDF/i);
    expect(g.faqs[0].q).toBe("Will the layout match my PDF exactly?");
    expect(g.inputFormats).toEqual([".PDF"]);
    expect(g.outputFormats).toEqual([".DOCX"]);
  });

  it("returns Khmer copy for the same tool with no untranslated keys", () => {
    const g = buildToolGuide({ tool, definition: pdfToWord, locale: "kh" });
    for (const s of [g.about, ...g.steps, ...g.limits, ...g.faqs.flatMap((f) => [f.q, f.a])]) {
      expect(s).not.toMatch(/^guide\./);
      expect(s).not.toContain("{{");
    }
    expect(g.steps[0]).toMatch(/[ក-៿]/);
  });

  it("builds generic steps from the definition for other tools", () => {
    const g = buildToolGuide({ tool: { name: "Merge PDF", slug: "merge-pdf", strategy: "SERVER_PYTHON" }, definition: merge, locale: "en" });
    expect(g.steps[0]).toContain("at least 2 files");
    expect(g.steps.length).toBeGreaterThanOrEqual(4);
    expect(g.limits.length).toBeGreaterThan(0);
  });

  it("describes browser-only tools as local", () => {
    const g = buildToolGuide({ tool: { name: "PDF Reader", slug: "pdf-reader", strategy: "CLIENT_SIDE" }, definition: { ...merge, files: { label: "PDF file", accept: [".pdf"], min: 1, max: 1 }, output: undefined }, locale: "en" });
    expect(g.clientSide).toBe(true);
    expect(g.privacy).toMatch(/browser/i);
    expect(g.limits.join(" ")).not.toMatch(/Your plan sets/);
  });
});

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
});

describe("GuideCollapsible default state", () => {
  it("honours defaultOpen", () => {
    render(<GuideCollapsible title="Open one" defaultOpen>Body</GuideCollapsible>);
    expect(screen.getByRole("button", { name: /Open one/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Body").closest("[role=region]")).not.toHaveAttribute("inert");
  });
});

describe("ToolDetailsSection", () => {
  it("opens About and Good to know by default and keeps every FAQ closed", () => {
    render(<ToolDetailsSection locale="en" tool={tool} definition={pdfToWord} limitations={null} content={{ sections: [], faqs: [] }} />);
    expect(screen.getByRole("button", { name: /About this tool/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: /Good to know/ })).toHaveAttribute("aria-expanded", "true");
    const faqSection = screen.getByRole("heading", { name: /Questions people ask/ }).closest("section") as HTMLElement;
    const faqButtons = Array.from(faqSection.querySelectorAll("button[aria-expanded]"));
    expect(faqButtons.length).toBeGreaterThanOrEqual(5);
    faqButtons.forEach((b) => expect(b).toHaveAttribute("aria-expanded", "false"));
    fireEvent.click(faqButtons[0]);
    expect(faqButtons[0]).toHaveAttribute("aria-expanded", "true");
  });

  it("renders one card, ignores boilerplate DB content and keeps edited content", () => {
    render(
      <ToolDetailsSection
        locale="en"
        tool={tool}
        definition={pdfToWord}
        limitations={null}
        content={{
          sections: [
            { id: "1", sectionKey: "overview", sectionType: "HTML", titleEn: "About PDF to Word", bodyHtmlEn: "<p>x Upload .PDF files and get clean DOCX results in seconds, with no software installation required.</p>" },
            { id: "2", sectionKey: "tips", sectionType: "HTML", titleEn: "Editor tip", bodyHtmlEn: "<p>Hand written tip</p>" },
          ],
          faqs: [
            { id: "f1", questionEn: "Are my files kept private when using PDF to Word?", answerHtmlEn: "<p>generic</p>" },
            { id: "f2", questionEn: "Custom question?", answerHtmlEn: "<p>Custom answer</p>" },
          ],
        }}
      />,
    );
    expect(screen.getByRole("heading", { name: /How to use/i })).toBeInTheDocument();
    expect(screen.getByText("Editor tip")).toBeInTheDocument();
    expect(screen.getByText("Custom question?")).toBeInTheDocument();
    expect(screen.queryByText(/kept private when using/)).toBeNull();
    expect(screen.getByText("Will the layout match my PDF exactly?")).toBeInTheDocument();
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
    act(() => { vi.advanceTimersByTime(700); });
    expect(scrollTo.mock.calls.length).toBeGreaterThan(first);
  });

  it("stops re-checking once the user interacts", () => {
    render(<ScrollToTop />);
    const afterMount = scrollTo.mock.calls.length;
    act(() => { window.dispatchEvent(new Event("pointerdown")); vi.advanceTimersByTime(700); });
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
