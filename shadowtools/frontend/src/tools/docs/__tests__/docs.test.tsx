import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { I18nProvider } from "@/context/i18n-provider";
import { buildFallbackDoc } from "../fallback";
import { docCoverage, docIssues } from "../coverage";
import { getRegisteredDoc, registerDocs, registeredDocSlugs, resetDocRegistry } from "../registry";
import { resolveToolDoc } from "../resolve";
import { ExamplesPanel } from "../examples-panel";
import { ToolDocumentation } from "../tool-documentation";
import { sampleDoc } from "./sample-doc";
import type { ToolDetail } from "@/features/categories";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => resetDocRegistry());

const wrap = (ui: React.ReactNode, locale: "en" | "kh" = "en") => <I18nProvider initialLocale={locale}>{ui}</I18nProvider>;

function detail(): ToolDetail {
  return {
    tool: {
      id: "1",
      code: "x",
      slug: "csv-to-json",
      name: "CSV to JSON",
      categorySlug: "developer-tools",
      categoryName: "Developer Tools",
      status: "READY",
      usable: true,
      strategy: "CLIENT_SIDE",
      shortDescription: "Convert CSV to JSON.",
    },
    definition: {
      files: null,
      options: [
        {
          name: "delimiter",
          label: "Delimiter",
          labelKh: "សញ្ញាបំបែក",
          type: "text",
          default: ",",
          help: "Column separator.",
          helpKh: "សញ្ញាបំបែកជួរឈរ។",
        },
      ],
      howTo: ["Paste CSV.", "Click Run."],
      workspace: { examples: [{ label: "Two rows", text: "a,b\n1,2" }] },
    },
    canonicalUrl: "",
    version: "1",
    related: [{ slug: "json-to-csv" } as never],
  };
}

describe("registry and coverage", () => {
  it("every registered doc is complete in English and Khmer", () => {
    const issues = registeredDocSlugs().flatMap((slug) => docIssues(getRegisteredDoc(slug)!));
    expect(issues).toEqual([]);
  });

  it("accepts a complete doc and reports each gap of an incomplete one", () => {
    expect(docIssues(sampleDoc())).toEqual([]);
    const broken = sampleDoc("x", { overview: { en: "ok", kh: " " }, steps: [], links: [{ label: { en: "a", kh: "b" }, url: "ftp://x" }] });
    const issues = docIssues(broken);
    expect(issues).toContain("x: overview (kh) is empty");
    expect(issues).toContain("x: steps has no entries");
    expect(issues).toContain("x: links[0].url must be http(s)");
  });

  it("docCoverage lists missing and incomplete slugs (the helper the Nginx docs test uses)", () => {
    registerDocs([sampleDoc("a"), sampleDoc("b", { security: [] })]);
    const cov = docCoverage(["a", "b", "c"]);
    expect(cov.ok).toBe(false);
    expect(cov.missing).toEqual(["c"]);
    expect(Object.keys(cov.incomplete)).toEqual(["b"]);
    expect(docCoverage(["a"]).ok).toBe(true);
  });
});

describe("fallback doc", () => {
  it("is built from steps, options, examples, FAQs and related tools", () => {
    const doc = buildFallbackDoc(detail(), {
      sections: [],
      faqs: [{ id: "f", questionEn: "Is it private?", questionKh: "ឯកជនទេ?", answerHtmlEn: "<p>Yes.</p>", answerHtmlKh: "<p>បាទ។</p>" }],
    });
    expect(doc.steps.map((s) => s.en)).toEqual(["Paste CSV.", "Click Run."]);
    expect(doc.fields[0]).toMatchObject({ name: "Delimiter", default: ",", description: { en: "Column separator.", kh: "សញ្ញាបំបែកជួរឈរ។" } });
    expect(doc.examples.basic[0].code).toBe("a,b\n1,2");
    expect(doc.faq?.[0]).toMatchObject({ question: { en: "Is it private?", kh: "ឯកជនទេ?" }, answer: { en: "Yes.", kh: "បាទ។" } });
    expect(doc.security[0].en).toMatch(/runs in your browser/i);
    expect(doc.related).toEqual(["json-to-csv"]);
  });

  it("prefers the registered doc and reports its source", () => {
    expect(resolveToolDoc(detail()).source).toBe("fallback");
    registerDocs([sampleDoc("csv-to-json")]);
    expect(resolveToolDoc(detail()).source).toBe("registry");
  });
});

describe("ToolDocumentation", () => {
  it("renders every section with anchors, a table of fields and copy buttons", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(wrap(<ToolDocumentation doc={sampleDoc()} />));
    for (const name of [
      "Overview",
      "How to use",
      "Fields and options",
      "Basic examples",
      "Advanced examples",
      "Common errors and troubleshooting",
      "Security considerations",
      "Version and module compatibility",
      "Test and verify",
      "Official links",
      "Related tools",
    ]) {
      expect(screen.getByRole("heading", { name: new RegExp(name) })).toBeInTheDocument();
    }
    expect(document.getElementById("errors")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Fields and options" })).getByText("nginxVersion")).toBeInTheDocument();
    const copies = screen.getAllByTestId("doc-copy");
    expect(copies.length).toBeGreaterThanOrEqual(4);
    fireEvent.click(copies[0]);
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("server {\n  listen 80;\n}"));
  });

  it("shows the Khmer text when the language is Khmer", () => {
    render(wrap(<ToolDocumentation doc={sampleDoc()} />, "kh"));
    expect(screen.getByText("ពិនិត្យ nginx.conf។")).toBeInTheDocument();
  });

  it("marks and explains a fallback doc and hides empty sections", () => {
    const doc = buildFallbackDoc(detail());
    render(wrap(<ToolDocumentation doc={doc} source="fallback" />));
    expect(screen.getByTestId("tool-documentation")).toHaveAttribute("data-source", "fallback");
    expect(screen.getByText(/built from the tool's description/i)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Common errors/ })).not.toBeInTheDocument();
  });
});

describe("ExamplesPanel", () => {
  it("lists basic and advanced examples, or an empty state", () => {
    const { unmount } = render(wrap(<ExamplesPanel doc={sampleDoc()} />));
    expect(screen.getAllByTestId("doc-example")).toHaveLength(2);
    unmount();
    render(wrap(<ExamplesPanel doc={sampleDoc("x", { examples: { basic: [], advanced: [] } })} />));
    expect(screen.getByText("No examples yet")).toBeInTheDocument();
  });
});
