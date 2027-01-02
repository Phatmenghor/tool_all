import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { I18nProvider } from "@/context/i18n-provider";
import { ExamplesPanel } from "@/tools/docs/examples-panel";
import { buildFallbackDoc } from "@/tools/docs/fallback";
import { planExamples, runExample } from "@/tools/docs/run-example";
import type { ToolDetail } from "@/features/categories";
import type { ClientTool } from "@/tools/types";

const labels = { sample: "Sample", defaults: "Default settings", input: "Input" };

const engine: ClientTool = {
  engineCode: "demo-upper",
  hideTextInput: true,
  run: ({ options }) => ({ text: `${String(options.input ?? "").toUpperCase()}|${options.mode}` }),
};

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/tools/registry", () => ({ loadClientTool: vi.fn(async () => engine) }));

const detail = (over: Partial<ToolDetail["definition"]> = {}, slug = "demo-upper"): ToolDetail => ({
  tool: {
    id: "1",
    code: "x",
    slug,
    name: "Demo",
    categorySlug: "developer-tools",
    categoryName: "Developer Tools",
    status: "READY",
    usable: true,
    strategy: "CLIENT_SIDE",
  },
  definition: {
    files: null,
    options: [
      { name: "input", label: "Text", type: "textarea", example: "hello", exampleKh: "សួស្តី" },
      { name: "mode", label: "Mode", type: "select", default: "a", options: [{ value: "a", label: "Mode A" }] },
    ],
    ...over,
  },
  canonicalUrl: "",
  version: "1",
  related: [],
});

describe("JSON in examples", () => {
  const doc = (slug: string) => ({
    ...buildFallbackDoc(detail({}, slug)),
    examples: { basic: [{ title: { en: "One", kh: "" }, code: '{"a":[1,2]}', output: '{"id":12345678901234567890}' }], advanced: [] },
  });
  const shown = (slug: string) => {
    render(
      <I18nProvider>
        <ExamplesPanel doc={doc(slug)} />
      </I18nProvider>,
    );
  };

  it("is indented, and Copy gives what is shown", async () => {
    const writeText = vi.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    shown("json-demo");
    fireEvent.click(screen.getAllByTestId("doc-copy")[0]);
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('{\n  "a": [\n    1,\n    2\n  ]\n}'));
    fireEvent.click(screen.getAllByTestId("doc-copy")[1]);
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('{\n  "id": 12345678901234567890\n}'));
  });

  it("stays as written for a tool that depends on the exact characters", async () => {
    const writeText = vi.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    shown("json-minifier");
    fireEvent.click(screen.getAllByTestId("doc-copy")[0]);
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('{"a":[1,2]}'));
  });
});

describe("worked examples", () => {
  it("uses the built-in sample when the tool stores no example, and runs the real engine on it", async () => {
    const plan = planExamples(detail(), engine, [], false, labels);
    expect(plan.mode).toBe("auto");
    expect(plan.cases[0]).toMatchObject({
      title: "Sample",
      inputs: [{ label: "Text", code: "hello" }],
      settings: [{ label: "Mode", value: "Mode A" }],
    });
    await expect(runExample(detail(), engine, plan.cases[0].example)).resolves.toEqual({ text: "HELLO|a" });
  });

  it("takes the Khmer sample in Khmer", () => {
    expect(planExamples(detail(), engine, [], true, labels).cases[0].inputs[0].code).toBe("សួស្តី");
  });

  it("does not run file tools or send data to the server by itself", () => {
    const files = { label: "PDF", accept: [".pdf"], min: 1, max: 1 };
    expect(planExamples(detail({ files }), engine, [], false, labels).mode).toBe("file");
    expect(planExamples(detail({}, "domain-dns-lookup"), engine, [], false, labels).mode).toBe("manual");
  });

  it("reads a pasted sample on the device instead of probing a live site", () => {
    const options: ToolDetail["definition"]["options"] = [
      {
        name: "mode",
        label: "Mode",
        type: "select",
        default: "public",
        options: [
          { value: "public", label: "Public" },
          { value: "local", label: "Local" },
        ],
      },
      { name: "input", label: "Headers", type: "textarea", example: "HTTP/1.1 200 OK" },
    ];
    const plan = planExamples(detail({ options }), engine, [], false, labels);
    expect(plan.mode).toBe("auto");
    expect(plan.cases[0].example.options).toMatchObject({ mode: "local" });
  });

  it("shows input, settings and output on the tab, and loads the example into the tool", async () => {
    const onUse = vi.fn();
    const d = detail();
    render(
      <I18nProvider initialLocale="en">
        <ExamplesPanel doc={buildFallbackDoc(d)} source="fallback" detail={d} onUse={onUse} />
      </I18nProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("example-output")).toHaveTextContent("HELLO|a"));
    expect(screen.queryByText("No examples yet")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("example-use"));
    expect(onUse).toHaveBeenCalledWith({ label: "", text: "", options: { input: "hello" } });
  });
});
