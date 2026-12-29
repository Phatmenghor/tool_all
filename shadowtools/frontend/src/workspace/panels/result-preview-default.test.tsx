/** Cron tools return HTML pages and Markdown reports: the result pane opens them drawn, not as source. */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { LayoutProps } from "../lib/types";
import { markdownToHtml } from "../lib/markdown-preview";
import { ResultPane } from "./result-pane";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

function show(subcategorySlug: string, mime: string, text: string) {
  const props = {
    detail: { tool: { slug: "cron-x", name: "x", categorySlug: "developer-tools", subcategorySlug } },
    engine: {},
    shape: { inputs: [], inputLanguage: "text", outputLanguage: "text" },
    session: { inputText: () => "" },
    runner: { output: { text, file: { name: "r", content: text, mime } }, error: null, running: false, stale: false },
  } as unknown as LayoutProps;
  return render(<ResultPane {...props} />);
}

describe("default result view of cron tools", () => {
  it("draws an HTML page in the sandboxed preview", () => {
    show("cron-tools", "text/html", "<table><tr><td>1</td></tr></table>");
    expect(screen.getByTestId("html-preview").getAttribute("srcdoc")).toContain("<table>");
  });

  it("draws a Markdown report as HTML", () => {
    show("cron-tools", "text/markdown", "# Title\n\n| a | b |\n| - | - |\n| 1 | 2 |\n");
    const doc = screen.getByTestId("html-preview").getAttribute("srcdoc")!;
    expect(doc).toContain("<h1>Title</h1>");
    expect(doc).toContain("<th>a</th>");
  });

  it("draws a Markdown report of a non-cron tool too", () => {
    show("data-generation", "text/markdown", "# Guide\n\n- one\n");
    expect(screen.getByTestId("html-preview").getAttribute("srcdoc")).toContain("<li>one</li>");
  });

  it("renders hostile HTML inside a fully sandboxed frame (no scripts, no same-origin)", () => {
    show("cron-tools", "text/html", '<script>alert(1)</script><a href="javascript:alert(1)">x</a>');
    const frame = screen.getByTestId("html-preview");
    expect(frame.getAttribute("sandbox")).toBe("");
    expect(frame.getAttribute("sandbox")).not.toMatch(/allow-scripts|allow-same-origin/);
  });

  it("never turns Markdown links into javascript: anchors", () => {
    show("cron-tools", "text/markdown", "[x](javascript:alert(1))");
    expect(screen.getByTestId("html-preview").getAttribute("srcdoc")).not.toMatch(/<a\s[^>]*href/i);
  });

  it("keeps the source for other tools", () => {
    show("other", "text/html", "<p>x</p>");
    expect(screen.queryByTestId("html-preview")).toBeNull();
  });
});

describe("markdownToHtml", () => {
  it("escapes markup in the text", () => {
    expect(markdownToHtml("<script>alert(1)</script> **b**")).toBe("<p>&lt;script&gt;alert(1)&lt;/script&gt; <strong>b</strong></p>");
  });
  it("makes lists and code blocks", () => {
    expect(markdownToHtml("- a\n- b\n\n```\n<x>\n```")).toBe("<ul>\n<li>a</li>\n<li>b</li>\n</ul>\n<pre><code>&lt;x&gt;</code></pre>");
  });
});
