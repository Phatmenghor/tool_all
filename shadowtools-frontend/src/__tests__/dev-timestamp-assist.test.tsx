import { describe, expect, it, vi, beforeAll, beforeEach, afterEach } from "vitest";
import userEvent from "@testing-library/user-event";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ClientToolWorkspace } from "@/components/tools/client-tool-workspace";
import { DevResultView, TimestampResultView } from "@/components/tools/dev-timestamp-assist";
import { isFieldHidden } from "@/components/tools/options-form";
import { ToolAssist, hasToolAssist } from "@/components/tools/tool-assist";
import { loadClientTool } from "@/tools/registry";
import type { OptionField, ToolDetail } from "@/types/catalog";

describe("Developer Tools IDE assists & smart options", () => {
  const writeText = vi.fn(async () => undefined);
  const origClipboard = navigator.clipboard;

  beforeAll(async () => {
    if (!HTMLElement.prototype.hasPointerCapture) {
      HTMLElement.prototype.hasPointerCapture = () => false;
    }
    if (!HTMLElement.prototype.releasePointerCapture) {
      HTMLElement.prototype.releasePointerCapture = () => undefined;
    }
    if (!HTMLElement.prototype.scrollIntoView) {
      HTMLElement.prototype.scrollIntoView = () => undefined;
    }
    await loadClientTool("unix-timestamp-converter");
  }, 20000);

  beforeEach(() => {
    writeText.mockClear();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: origClipboard,
      configurable: true,
    });
  });

  it("renders Summary-only 2-per-row layout in TimestampResultView with a single Copy button and no Download", () => {
    expect(hasToolAssist("unix-timestamp-converter")).toBe(false);

    const payload = JSON.stringify(
      {
        interpretedAs: "Unix timestamp in seconds",
        unixSeconds: 1700000000,
        unixMilliseconds: 1700000000000,
        unixMicroseconds: 1700000000000000,
        iso8601Utc: "2023-11-14T22:13:20Z",
        rfc2822Utc: "Tue, 14 Nov 2023 22:13:20 GMT",
        dayOfWeek: "Tuesday",
        dayOfYear: 318,
        isoWeek: 46,
        timezone: "UTC+07:00",
        iso8601Local: "2023-11-15T05:13:20+07:00",
        localDateTime: "2023-11-15 05:13:20",
      },
      null,
      2,
    );

    render(<TimestampResultView jsonText={payload} />);

    // Structured Summary only: no JSON editor, no tabs, no Download, single Copy button in header
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ts-download-json")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /download/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId("code-editor-textarea")).not.toBeInTheDocument();

    const copyBtn = screen.getByTestId("ts-copy-result");
    expect(screen.getAllByRole("button", { name: /copy/i })).toHaveLength(1);
    fireEvent.click(copyBtn);
    expect(writeText).toHaveBeenCalledWith(payload);

    const list = screen.getByTestId("ts-readable-list");
    expect(list.className).toContain("md:grid-cols-2");
    expect(list).toHaveTextContent("Date & Time (UTC)");
    expect(list).toHaveTextContent("Tue, 14 Nov 2023 22:13:20 GMT");
    expect(list).toHaveTextContent("Unix (s)");
    expect(list).toHaveTextContent("2023-11-15 05:13:20");
  });

  it("returns null from TimestampResultView when given invalid JSON", () => {
    const { container } = render(<TimestampResultView jsonText="not json" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders Cron preset select dropdown and auto-detects 5-field & 6-field cron expressions", async () => {
    const onChange = vi.fn();
    expect(hasToolAssist("cron-expression-parser")).toBe(true);

    render(
      <ToolAssist
        slug="cron-expression-parser"
        files={[]}
        values={{ input: "", count: 5 }}
        onChange={onChange}
      />,
    );

    const user = userEvent.setup();
    await user.click(screen.getByTestId("cron-preset-select"));
    await user.click(await screen.findByRole("option", { name: /Every 5 minutes/i }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ input: "*/5 * * * *" }));

    const cronTool = await loadClientTool("cron-expression-parser");
    expect(cronTool).not.toBeNull();

    // Auto-detects 5-field even if withSeconds=true was passed
    const res5 = await cronTool!.run({ text: "", options: { input: "*/5 * * * *", withSeconds: true, count: 3 } });
    expect(JSON.parse(res5.text!)).toMatchObject({ valid: true, expression: "*/5 * * * *" });

    // Auto-detects 6-field (leading seconds) without needing any checkbox
    const res6 = await cronTool!.run({ text: "", options: { input: "*/30 * * * * *", count: 3 } });
    const parsed6 = JSON.parse(res6.text!);
    expect(parsed6).toMatchObject({ valid: true, fields: expect.objectContaining({ second: "*/30" }) });
    expect(parsed6.description).toContain("seconds: */30");

    // Rejects invalid field counts
    await expect(cronTool!.run({ text: "", options: { input: "* * *" } })).rejects.toThrow(/Expected 5 fields/);
  });

  it("hides uuid namespace/name on v4 and base64-decoder charset on hex output", () => {
    const uuidFields: OptionField[] = [
      { name: "version", label: "Version", type: "select", default: "v4", options: [{ value: "v4", label: "v4" }, { value: "v5", label: "v5" }] },
      { name: "namespace", label: "Namespace", type: "select", default: "dns", options: [{ value: "dns", label: "DNS" }] },
      { name: "name", label: "Name", type: "text", default: "" },
    ];
    expect(isFieldHidden(uuidFields[1], uuidFields, { version: "v4" })).toBe(true);
    expect(isFieldHidden(uuidFields[2], uuidFields, { version: "v4" })).toBe(true);
    expect(isFieldHidden(uuidFields[1], uuidFields, { version: "v5" })).toBe(false);
    expect(isFieldHidden(uuidFields[2], uuidFields, { version: "v5" })).toBe(false);

    const b64Fields: OptionField[] = [
      { name: "output", label: "Show result as", type: "select", default: "text", options: [{ value: "text", label: "Text" }, { value: "hex", label: "Hex" }] },
      { name: "charset", label: "Text encoding", type: "select", default: "utf-8", options: [{ value: "utf-8", label: "UTF-8" }] },
    ];
    expect(isFieldHidden(b64Fields[1], b64Fields, { output: "hex" })).toBe(true);
    expect(isFieldHidden(b64Fields[1], b64Fields, { output: "text" })).toBe(false);

    const hashFields: OptionField[] = [
      { name: "encoding", label: "Output encoding", type: "select", default: "hex", options: [{ value: "hex", label: "Hex" }, { value: "base64", label: "Base64" }] },
      { name: "uppercase", label: "Uppercase", type: "boolean", default: false },
    ];
    expect(isFieldHidden(hashFields[1], hashFields, { encoding: "base64" })).toBe(true);
    expect(isFieldHidden(hashFields[1], hashFields, { encoding: "hex" })).toBe(false);
  });

  it("renders multi-line full Summary without ellipsis truncation for word-char-byte-counter and cron, and keeps editor for SQL/YAML", () => {
    const counterPayload = JSON.stringify({
      characters: 120,
      words: 20,
      topWords: [
        { word: "alpha", count: 5 },
        { word: "bravo", count: 4 },
        { word: "charlie", count: 3 },
        { word: "delta", count: 2 },
        { word: "echo", count: 2 },
        { word: "foxtrot", count: 1 },
        { word: "golf", count: 1 },
      ],
      note: "Words are counted between spaces; languages written without spaces (Khmer, Thai, Chinese) count each space-separated phrase as one word.",
    });
    const { unmount } = render(<DevResultView slug="word-char-byte-counter" text={counterPayload} filename="counts.json" />);

    const summary = screen.getByTestId("ts-readable-list");
    expect(summary.className).toContain("md:grid-cols-2");
    expect(screen.queryByTestId("code-editor-textarea")).not.toBeInTheDocument();

    // All 7 topWords render cleanly as chips without truncation or (+N more)
    expect(summary).toHaveTextContent("Top Words (7)");
    expect(summary).toHaveTextContent("foxtrot");
    expect(summary).toHaveTextContent("golf");
    expect(summary).not.toHaveTextContent("more)");
    expect(summary).toHaveTextContent("Khmer, Thai, Chinese");

    // Long / multi-line items span full width (md:col-span-2)
    const topWordsCard = screen.getByText("Top Words (7)").closest("div.md\\:col-span-2");
    expect(topWordsCard).not.toBeNull();
    unmount();

    // cron-expression-parser renders Summary-only with readable Description prose card + numbered Next Runs list
    const cronPayload = JSON.stringify({
      valid: true,
      expression: "*/15 9-17 * * 1-5",
      fields: { minute: "*/15", hour: "9-17", "day of month": "*", month: "*", "day of week": "1-5" },
      description: "Every 15 minutes, between 09:00 and 17:59 on weekdays (Monday to Friday)",
      timezone: "UTC",
      nextRuns: [
        "2026-12-16 09:00:00 UTC (Wed)",
        "2026-12-16 09:15:00 UTC (Wed)",
        "2026-12-16 09:30:00 UTC (Wed)",
        "2026-12-16 09:45:00 UTC (Wed)",
        "2026-12-16 10:00:00 UTC (Wed)",
        "2026-12-16 10:15:00 UTC (Wed)",
      ],
    });
    const { unmount: unmountCron } = render(
      <DevResultView slug="cron-expression-parser" text={cronPayload} filename="cron.json" />,
    );
    const cronSummary = screen.getByTestId("ts-readable-list");
    expect(cronSummary.className).toContain("md:grid-cols-2");
    expect(screen.queryByTestId("code-editor-textarea")).not.toBeInTheDocument();
    expect(cronSummary).toHaveTextContent("Every 15 minutes, between 09:00 and 17:59 on weekdays (Monday to Friday)");
    expect(cronSummary).toHaveTextContent("Next Runs (6)");
    expect(cronSummary).toHaveTextContent("2026-12-16 10:15:00 UTC (Wed)");
    expect(cronSummary.querySelectorAll("ol li")).toHaveLength(6);

    // Summary container supports bounded scroll + portal Fullscreen lock (and Escape restores page scroll)
    expect(cronSummary.parentElement?.className).toContain("max-h-[560px]");
    fireEvent.click(screen.getByTestId("ts-result-fullscreen"));
    const fsPreview = screen.getByTestId("ts-ide-preview");
    expect(fsPreview.parentElement).toBe(document.body);
    expect(fsPreview.className).toContain("fixed inset-0");
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByTestId("ts-ide-preview").className).not.toContain("fixed inset-0");
    expect(document.documentElement.style.overflow).toBe("");
    expect(document.body.style.overflow).toBe("");
    unmountCron();

    const { unmount: unmountSql } = render(
      <DevResultView slug="sql-formatter" text={"SELECT id\nFROM users;"} filename="formatted.sql" />,
    );
    expect(screen.queryByTestId("ts-readable-list")).not.toBeInTheDocument();
    expect(screen.getByTestId("app-code-editor")).toHaveTextContent("sql");
    expect((screen.getByTestId("code-editor-textarea") as HTMLTextAreaElement).value).toContain("SELECT id");

    // Editor supports bounded scroll + portal Fullscreen lock (and Escape restores page scroll)
    expect(screen.getByTestId("app-code-editor").innerHTML).toContain("max-h-[560px]");
    fireEvent.click(screen.getByTestId("code-editor-fullscreen"));
    const fsEditor = screen.getByTestId("app-code-editor");
    expect(fsEditor.parentElement).toBe(document.body);
    expect(fsEditor.className).toContain("fixed inset-0");
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByTestId("app-code-editor").className).not.toContain("fixed inset-0");
    expect(document.documentElement.style.overflow).toBe("");
    expect(document.body.style.overflow).toBe("");
    unmountSql();

    render(<DevResultView slug="json-to-yaml" text={"name: ShadowTools\n"} filename="converted.yaml" />);
    expect(screen.queryByTestId("ts-readable-list")).not.toBeInTheDocument();
    expect(screen.getByTestId("app-code-editor")).toHaveTextContent("yaml");
  });

  it("supports full lorem-ipsum-generator options, hides paragraph options for words/lists, and renders Result under Run", async () => {
    const loremFields: OptionField[] = [
      {
        name: "unit",
        label: "Create",
        type: "select",
        default: "paragraphs",
        options: [
          { value: "paragraphs", label: "Paragraphs" },
          { value: "sentences", label: "Sentences" },
          { value: "words", label: "Words" },
          { value: "lists", label: "List items" },
        ],
      },
      { name: "count", label: "How many", type: "number", min: 1, max: 5000, default: 3 },
      {
        name: "format",
        label: "Output format",
        type: "select",
        default: "plain",
        options: [
          { value: "plain", label: "Plain text" },
          { value: "html", label: "HTML" },
          { value: "markdown", label: "Markdown" },
          { value: "json", label: "JSON array" },
        ],
      },
      { name: "paragraphLength", label: "Paragraph length", type: "select", default: "medium" },
      { name: "startWithLorem", label: "Start with Lorem", type: "boolean", default: true },
      { name: "includeHeadings", label: "Include section headings", type: "boolean", default: false },
      { name: "seed", label: "Variation number", type: "number", min: 0, default: 1 },
    ];
    expect(isFieldHidden(loremFields[3], loremFields, { unit: "paragraphs" })).toBe(false);
    expect(isFieldHidden(loremFields[5], loremFields, { unit: "paragraphs" })).toBe(false);
    expect(isFieldHidden(loremFields[3], loremFields, { unit: "words" })).toBe(true);
    expect(isFieldHidden(loremFields[5], loremFields, { unit: "lists" })).toBe(true);

    const loremTool = await loadClientTool("lorem-ipsum-generator");
    expect(loremTool).not.toBeNull();

    const htmlRes = await loremTool!.run({
      text: "",
      options: { unit: "paragraphs", count: 2, format: "html", paragraphLength: "short", includeHeadings: true, seed: 2 },
    });
    expect(htmlRes.text).toContain("<h2>");
    expect(htmlRes.text).toContain("<p>");
    expect(htmlRes.file?.name).toBe("lorem-ipsum.html");

    const listMdRes = await loremTool!.run({
      text: "",
      options: { unit: "lists", count: 4, format: "markdown", seed: 1 },
    });
    expect(listMdRes.text!.trim().split("\n")).toHaveLength(4);
    expect(listMdRes.text).toMatch(/^- /m);
    expect(listMdRes.file?.name).toBe("lorem-ipsum.md");

    const jsonRes = await loremTool!.run({
      text: "",
      options: { unit: "sentences", count: 3, format: "json", seed: 1 },
    });
    expect(JSON.parse(jsonRes.text!)).toHaveLength(3);
    expect(jsonRes.file?.name).toBe("lorem-ipsum.json");

    // Workspace places Result UNDER the Run button
    const loremDetail = {
      tool: {
        id: "devt_044",
        code: "devt_044",
        name: "Lorem Ipsum Generator",
        slug: "lorem-ipsum-generator",
        categorySlug: "developer-tools",
        categoryName: "Developer Tools",
        status: "READY",
        usable: true,
        strategy: "CLIENT_SIDE",
        engineCode: "lorem-ipsum-generator",
      },
      definition: { files: null, options: loremFields, output: "text" },
      canonicalUrl: "https://x.test/lorem-ipsum-generator",
      version: "1",
      related: [],
    } as unknown as ToolDetail;

    render(<ClientToolWorkspace detail={loremDetail} />);

    const runBtn = await screen.findByRole("button", { name: /^run$/i }, { timeout: 8000 });
    await act(async () => {
      fireEvent.click(runBtn);
    });

    await waitFor(
      () => {
        expect(screen.getByTestId("ts-ide-preview")).toBeInTheDocument();
      },
      { timeout: 8000 },
    );

    const preview = screen.getByTestId("ts-ide-preview");
    expect(runBtn.compareDocumentPosition(preview) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect((screen.getByTestId("code-editor-textarea") as HTMLTextAreaElement).value).toContain("Lorem ipsum dolor sit amet");
  }, 15000);

  it("renders lean ClientToolWorkspace with UTC offset select and 2-row Summary after input", async () => {
    const tsDetail = {
      tool: {
        id: "devt_061",
        code: "devt_061",
        name: "Unix Timestamp Converter",
        slug: "unix-timestamp-converter",
        categorySlug: "developer-tools",
        categoryName: "Developer Tools",
        status: "READY",
        usable: true,
        strategy: "CLIENT_SIDE",
        engineCode: "unix-timestamp-converter",
      },
      definition: {
        files: null,
        options: [
          { name: "input", label: "Timestamp or date", type: "text", required: true, example: "1700000000" },
          { name: "unit", label: "Timestamp unit", type: "select", default: "auto", options: [{ value: "auto", label: "Detect automatically" }] },
          {
            name: "timezone",
            label: "Also show time in (UTC offset)",
            type: "utcOffset",
            default: "UTC",
          },
        ],
        output: "text",
      },
      canonicalUrl: "https://x.test/unix-timestamp-converter",
      version: "1",
      related: [],
    } as unknown as ToolDetail;

    render(<ClientToolWorkspace detail={tsDetail} />);

    // Before input: no IDE result panel above or below inputs
    expect(screen.queryByTestId("ts-ide-preview")).not.toBeInTheDocument();

    // Header has a single "Try an example" button on the right
    const headerBtn = screen.getByTestId("workspace-try-example");
    expect(headerBtn).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /try an example/i })).toHaveLength(1);

    // Timezone renders as searchable AppTimezoneSelect combobox
    const tzSelect = screen.getByLabelText(/Also show time in \(UTC offset\)/i);
    expect(tzSelect).toHaveAttribute("role", "combobox");

    await act(async () => {
      fireEvent.click(headerBtn);
    });

    await waitFor(
      () => {
        expect(screen.getByTestId("ts-readable-list")).toBeInTheDocument();
      },
      { timeout: 8000 },
    );

    expect(screen.getByTestId("ts-readable-list")).toHaveTextContent("2023-11-14T22:13:20Z");
    expect(screen.queryByTestId("code-editor-textarea")).not.toBeInTheDocument();

    // Search "Phnom Penh" in AppTimezoneSelect and pick UTC+07:00 -> updates Summary
    const user = userEvent.setup();
    await user.click(tzSelect);
    const searchInput = await screen.findByTestId("timezone-search-input");
    await user.type(searchInput, "Phnom Penh");
    await user.click(await screen.findByRole("option", { name: /UTC\+07:00/i }));

    await waitFor(
      () => {
        expect(screen.getByTestId("ts-readable-list")).toHaveTextContent("2023-11-15 05:13:20");
      },
      { timeout: 8000 },
    );
  }, 15000);
});
