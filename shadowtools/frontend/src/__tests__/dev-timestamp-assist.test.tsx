import { describe, expect, it, vi, beforeAll, beforeEach, afterEach } from "vitest";
import userEvent from "@testing-library/user-event";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AppDownloadMenu } from "@/components/custom";
import { DevResultView, TimestampResultView } from "@/components/tools/dev-timestamp-assist";
import { isFieldHidden, OptionsForm } from "@/components/tools/options-form";
import { ToolAssist, hasToolAssist } from "@/components/tools/tool-assist";
import { exportResultFile } from "@/lib/export-result";
import { loadClientTool } from "@/tools/registry";
import type { OptionField } from "@/features/categories";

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

    // Structured Summary only: no JSON editor, no tabs, header Copy + Download menu
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ts-download-json")).not.toBeInTheDocument();
    expect(screen.getByTestId("ts-download-menu")).toBeInTheDocument();
    expect(screen.queryByTestId("code-editor-textarea")).not.toBeInTheDocument();

    const copyBtn = screen.getByTestId("ts-copy-result");
    expect(screen.getAllByRole("button", { name: /copy/i })).toHaveLength(1);
    expect(copyBtn.querySelector("span.sr-only")?.className).toContain("sm:not-sr-only");
    fireEvent.click(copyBtn);
    expect(writeText).toHaveBeenCalledWith(payload);

    const list = screen.getByTestId("ts-readable-list");
    expect(list.className).toContain("grid-cols-1");
    expect(list.className).toContain("md:grid-cols-2");
    expect(list.className).toContain("rounded-xl");
    expect(list.querySelectorAll(":scope > div.rounded-xl")).toHaveLength(0);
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

    render(<ToolAssist slug="cron-expression-parser" files={[]} values={{ input: "", count: 5 }} onChange={onChange} />);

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
      {
        name: "version",
        label: "Version",
        type: "select",
        default: "v4",
        options: [
          { value: "v4", label: "v4" },
          { value: "v5", label: "v5" },
        ],
      },
      { name: "namespace", label: "Namespace", type: "select", default: "dns", options: [{ value: "dns", label: "DNS" }] },
      { name: "name", label: "Name", type: "text", default: "" },
    ];
    expect(isFieldHidden(uuidFields[1], uuidFields, { version: "v4" })).toBe(true);
    expect(isFieldHidden(uuidFields[2], uuidFields, { version: "v4" })).toBe(true);
    expect(isFieldHidden(uuidFields[1], uuidFields, { version: "v5" })).toBe(false);
    expect(isFieldHidden(uuidFields[2], uuidFields, { version: "v5" })).toBe(false);

    const b64Fields: OptionField[] = [
      {
        name: "output",
        label: "Show result as",
        type: "select",
        default: "text",
        options: [
          { value: "text", label: "Text" },
          { value: "hex", label: "Hex" },
        ],
      },
      { name: "charset", label: "Text encoding", type: "select", default: "utf-8", options: [{ value: "utf-8", label: "UTF-8" }] },
    ];
    expect(isFieldHidden(b64Fields[1], b64Fields, { output: "hex" })).toBe(true);
    expect(isFieldHidden(b64Fields[1], b64Fields, { output: "text" })).toBe(false);

    const hashFields: OptionField[] = [
      {
        name: "encoding",
        label: "Output encoding",
        type: "select",
        default: "hex",
        options: [
          { value: "hex", label: "Hex" },
          { value: "base64", label: "Base64" },
        ],
      },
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
    expect(summary.className).toContain("grid-cols-1");
    expect(summary.className).toContain("md:grid-cols-2");
    expect(summary.className).toContain("rounded-xl");
    expect(summary.querySelectorAll(":scope > div.rounded-xl")).toHaveLength(0);
    expect(screen.queryByTestId("code-editor-textarea")).not.toBeInTheDocument();

    // All 7 topWords render cleanly as chips without truncation or (+N more)
    expect(summary).toHaveTextContent("Top Words (7)");
    expect(summary).toHaveTextContent("foxtrot");
    expect(summary).toHaveTextContent("golf");
    expect(summary).not.toHaveTextContent("more)");
    expect(summary).toHaveTextContent("Khmer, Thai, Chinese");

    // Top Words block spans md:col-span-2 inside the single summary card without inner card rounding
    const topWordsRow = screen.getByText("Top Words (7)").closest("div[class*='md:col-span-2']");
    expect(topWordsRow).not.toBeNull();
    expect(topWordsRow?.className).not.toContain("rounded-xl");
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
    const { unmount: unmountCron } = render(<DevResultView slug="cron-expression-parser" text={cronPayload} filename="cron.json" />);
    const cronSummary = screen.getByTestId("ts-readable-list");
    expect(cronSummary.className).toContain("grid-cols-1");
    expect(cronSummary.className).toContain("md:grid-cols-2");
    expect(cronSummary.className).toContain("rounded-xl");
    expect(screen.queryByTestId("code-editor-textarea")).not.toBeInTheDocument();
    expect(cronSummary).toHaveTextContent("Every 15 minutes, between 09:00 and 17:59 on weekdays (Monday to Friday)");
    expect(cronSummary).toHaveTextContent("Next Runs (6)");
    expect(cronSummary).toHaveTextContent("2026-12-16 10:15:00 UTC (Wed)");
    expect(cronSummary.querySelectorAll("ol li")).toHaveLength(6);

    // Summary container expands to full natural height inline (no inner scrollbars) + portal Fullscreen lock (and Escape restores page scroll)
    expect(cronSummary.parentElement?.className).not.toContain("max-h-[560px]");
    expect(cronSummary.parentElement?.className).not.toContain("overflow-y-auto");
    expect(cronSummary.querySelector("ol")?.className).not.toContain("max-h-72");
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

    const { unmount: unmountSql } = render(<DevResultView slug="sql-formatter" text={"SELECT id\nFROM users;"} filename="formatted.sql" />);
    expect(screen.queryByTestId("ts-readable-list")).not.toBeInTheDocument();
    expect(screen.getByTestId("app-code-editor")).toHaveTextContent("sql");
    expect((screen.getByTestId("code-editor-textarea") as HTMLTextAreaElement).value).toContain("SELECT id");

    // Editor has single Copy & Download menu in its toolbar (no duplicate outer Copy), no vertical scrollbar inline, and portal Fullscreen scroll
    expect(screen.queryByTestId("ts-copy-result")).not.toBeInTheDocument();
    expect(screen.getByTestId("code-editor-copy")).toBeInTheDocument();
    expect(screen.getByTestId("code-editor-download")).toBeInTheDocument();
    fireEvent.change(screen.getByTestId("code-editor-textarea"), { target: { value: "SELECT id, name\nFROM users;" } });
    fireEvent.click(screen.getByTestId("code-editor-copy"));
    expect(writeText).toHaveBeenCalledWith("SELECT id, name\nFROM users;");

    expect(screen.getByTestId("app-code-editor").innerHTML).not.toContain("max-h-[560px]");
    expect(screen.getByTestId("code-editor-textarea").className).toContain("overflow-y-hidden");
    fireEvent.click(screen.getByTestId("code-editor-fullscreen"));
    const fsEditor = screen.getByTestId("app-code-editor");
    expect(fsEditor.parentElement).toBe(document.body);
    expect(fsEditor.className).toContain("fixed inset-0");
    expect(screen.getByTestId("code-editor-textarea").className).toContain("overflow-y-auto");
    expect(screen.getByTestId("code-editor-copy")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("code-editor-copy"));
    expect(writeText).toHaveBeenLastCalledWith("SELECT id, name\nFROM users;");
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

  it("pairs adjacent textareas 2-in-1-row in OptionsForm while keeping single textareas full-width", () => {
    const pairedFields: OptionField[] = [
      { name: "original", label: "Original text", type: "textarea", required: true },
      { name: "modified", label: "Changed text", type: "textarea", required: true },
      { name: "singleNotes", label: "Notes", type: "textarea" },
    ];
    render(<OptionsForm fields={pairedFields} values={{ original: "", modified: "", singleNotes: "" }} onChange={() => undefined} />);

    expect(screen.getByTestId("opt-field-original").className).not.toContain("md:col-span-2");
    expect(screen.getByTestId("opt-field-modified").className).not.toContain("md:col-span-2");
    expect(screen.getByTestId("opt-field-singleNotes").className).toContain("md:col-span-2");
  });

  it("supports multi-format download (.txt, .pdf, .json, .md, .csv, .html, original) via exportResultFile & AppDownloadMenu", async () => {
    const downloads: { name: string; size: number; type: string; blob?: Blob }[] = [];
    const blobs = new Map<string, Blob>();
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    let seq = 0;
    URL.createObjectURL = vi.fn((b: Blob) => {
      const u = `blob:exp/${++seq}`;
      blobs.set(u, b);
      return u;
    });
    URL.revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      const b = blobs.get(this.href);
      if (this.download) downloads.push({ name: this.download, size: b?.size ?? -1, type: b?.type ?? "", blob: b });
    });

    try {
      for (const fmt of ["txt", "json", "md", "csv", "html", "pdf", "original"] as const) {
        const res = await exportResultFile({
          text: "SELECT id, name FROM users;",
          data: { tool: "sql-formatter", rows: 2 },
          filename: "formatted.sql",
          title: "SQL Result",
          format: fmt,
        });
        expect(res.size).toBeGreaterThan(0);
      }

      expect(downloads.map((d) => d.name)).toEqual([
        "formatted.txt",
        "formatted.json",
        "formatted.md",
        "formatted.csv",
        "formatted.html",
        "formatted.pdf",
        "formatted.sql",
      ]);

      const pdfText = await downloads[5].blob!.slice(0, 5).text();
      expect(pdfText).toBe("%PDF-");

      const user = userEvent.setup();
      render(<AppDownloadMenu text="hello\nworld" filename="sample.sql" title="Sample" data-testid="dl-test" />);
      await user.click(screen.getByTestId("dl-test"));
      expect(await screen.findByTestId("dl-test-item-original")).toHaveTextContent(".sql");
      expect(screen.getByTestId("dl-test-item-txt")).toHaveTextContent(".txt");
      expect(screen.getByTestId("dl-test-item-pdf")).toHaveTextContent(".pdf");
      await user.click(screen.getByTestId("dl-test-item-txt"));
      await waitFor(() => expect(downloads.some((d) => d.name === "sample.txt")).toBe(true));
    } finally {
      clickSpy.mockRestore();
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  }, 15000);

  it("supports complete password-generator modes & options with conditional visibility", async () => {
    const pwFields: OptionField[] = [
      {
        name: "mode",
        label: "Generator mode",
        type: "select",
        default: "random",
        options: [
          { value: "random", label: "Random characters" },
          { value: "passphrase", label: "Memorable passphrase" },
          { value: "pin", label: "Numeric PIN" },
        ],
      },
      { name: "length", label: "Length", type: "number", min: 4, max: 256, default: 16 },
      { name: "count", label: "How many", type: "number", min: 1, max: 100, default: 1 },
      { name: "wordCount", label: "Number of words", type: "number", min: 3, max: 12, default: 4 },
      { name: "separator", label: "Word separator", type: "select", default: "-" },
      { name: "capitalize", label: "Capitalize words", type: "boolean", default: true },
      { name: "includeNumber", label: "Add a number", type: "boolean", default: true },
      { name: "lowercase", label: "Lowercase", type: "boolean", default: true },
      { name: "uppercase", label: "Uppercase", type: "boolean", default: true },
      { name: "digits", label: "Digits", type: "boolean", default: true },
      { name: "symbols", label: "Symbols", type: "boolean", default: true },
      { name: "customSymbols", label: "Custom symbols", type: "text" },
      { name: "excludeAmbiguous", label: "Avoid ambiguous", type: "boolean", default: false },
      { name: "excludeChars", label: "Exclude chars", type: "text" },
      { name: "noDuplicate", label: "No repeated chars", type: "boolean", default: false },
      { name: "beginWithLetter", label: "Start with letter", type: "boolean", default: false },
    ];

    const byName = (n: string) => pwFields.find((f) => f.name === n)!;
    // random mode
    expect(isFieldHidden(byName("wordCount"), pwFields, { mode: "random" })).toBe(true);
    expect(isFieldHidden(byName("customSymbols"), pwFields, { mode: "random", symbols: true })).toBe(false);
    expect(isFieldHidden(byName("customSymbols"), pwFields, { mode: "random", symbols: false })).toBe(true);
    expect(isFieldHidden(byName("length"), pwFields, { mode: "random" })).toBe(false);
    // passphrase mode
    expect(isFieldHidden(byName("wordCount"), pwFields, { mode: "passphrase" })).toBe(false);
    expect(isFieldHidden(byName("length"), pwFields, { mode: "passphrase" })).toBe(true);
    expect(isFieldHidden(byName("lowercase"), pwFields, { mode: "passphrase" })).toBe(true);
    expect(isFieldHidden(byName("noDuplicate"), pwFields, { mode: "passphrase" })).toBe(true);
    // pin mode
    expect(isFieldHidden(byName("length"), pwFields, { mode: "pin" })).toBe(false);
    expect(isFieldHidden(byName("noDuplicate"), pwFields, { mode: "pin" })).toBe(false);
    expect(isFieldHidden(byName("symbols"), pwFields, { mode: "pin" })).toBe(true);

    const pwTool = await loadClientTool("password-generator");
    expect(pwTool).not.toBeNull();

    const phraseRes = await pwTool!.run({
      text: "",
      options: { mode: "passphrase", wordCount: 4, separator: "-", capitalize: true, includeNumber: true, count: 2 },
    });
    const phrases = phraseRes.text!.trim().split("\n");
    expect(phrases).toHaveLength(2);
    expect(phrases[0].split("-")).toHaveLength(4);
    expect(phrases[0]).toMatch(/\d{2}/);

    const pinRes = await pwTool!.run({
      text: "",
      options: { mode: "pin", length: 6, count: 3, noDuplicate: true },
    });
    const pins = pinRes.text!.trim().split("\n");
    expect(pins).toHaveLength(3);
    for (const p of pins) {
      expect(p).toMatch(/^\d{6}$/);
      expect(new Set(p).size).toBe(6);
    }

    const customRes = await pwTool!.run({
      text: "",
      options: {
        mode: "random",
        length: 12,
        count: 5,
        lowercase: true,
        uppercase: true,
        digits: false,
        symbols: true,
        customSymbols: "@#",
        excludeChars: "abc",
        noDuplicate: true,
        beginWithLetter: true,
      },
    });
    for (const pw of customRes.text!.trim().split("\n")) {
      expect(pw).toHaveLength(12);
      expect(pw[0]).toMatch(/[A-Za-z]/);
      expect(new Set(pw).size).toBe(12);
      expect(pw).not.toMatch(/[abc0-9]/);
    }
  }, 15000);
});
