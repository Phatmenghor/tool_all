/* The generated picture (or HTML report) of real engines must be visible in the shared result pane. */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { decode } from "fast-png";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DG_TOOLS } from "@/tools/client/datagen";
import { toEngine as dgEngine } from "@/tools/client/datagen/core/spec";
import { COLOR_ENGINES } from "@/tools/client/color";
import { visualizationMore } from "@/tools/client/cron/tools/visualization-b";
import { toEngine as cronEngine } from "@/tools/client/cron/core/spec";
import { toOutput, type EngineResult } from "@/tools/client/shared/report";
import { encodePng } from "@/tools/client/shared/png";
import type { ClientToolOutput } from "@/tools/types";
import type { LayoutProps } from "../lib/types";
import { ResultPane } from "./result-pane";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

let shown: Blob[] = [];
beforeEach(() => {
  shown = [];
  URL.createObjectURL = vi.fn((b: Blob) => (shown.push(b), `blob:test-${shown.length}`));
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => vi.restoreAllMocks());

const bytes = (b: Blob) =>
  new Promise<Uint8Array>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(new Uint8Array(r.result as ArrayBuffer));
    r.onerror = () => reject(r.error);
    r.readAsArrayBuffer(b);
  });

function show(slug: string, categorySlug: string, output: ClientToolOutput) {
  const props = {
    detail: { tool: { slug, name: slug, categorySlug, subcategorySlug: "x" } },
    engine: {},
    shape: { inputs: [], inputLanguage: "text", outputLanguage: "text" },
    session: { inputText: () => "" },
    runner: { output, error: null, running: false, stale: false },
  } as unknown as LayoutProps;
  return render(<ResultPane {...props} />);
}

const svgSize = async (b: Blob) => {
  const doc = new DOMParser().parseFromString(new TextDecoder().decode(await bytes(b)), "image/svg+xml");
  expect(doc.querySelector("parsererror")).toBeNull();
  return [doc.documentElement.getAttribute("width"), doc.documentElement.getAttribute("height")];
};

describe("generated pictures are visible in the result", () => {
  it.each([
    ["avatar-generator", { count: 1, seed: "a", size: 96, format: "svg" }, "", "image/svg+xml", 96, 96],
    ["initials-avatar-generator", { size: 80, format: "svg" }, "Sokha Chan", "image/svg+xml", 80, 80],
    ["identicon-generator", { size: 120, format: "svg" }, "alice@example.com", "image/svg+xml", 120, 120],
    ["random-svg-generator", { width: 300, height: 150, seed: "r", shapes: 5 }, "", "image/svg+xml", 300, 150],
    ["placeholder-image-generator", { width: 64, height: 32, seed: "p", format: "png" }, "", "image/png", 64, 32],
    ["test-gif-generator", { width: 40, height: 20, seed: "g", frames: 2, delayMs: 100 }, "", "image/gif", 40, 20],
  ] as const)("%s", async (slug, options, text, mime, w, h) => {
    const result = (await dgEngine(DG_TOOLS[slug])({ text, options })) as EngineResult;
    show(slug, "test-data-generator-tools", toOutput(slug, result));
    const img = await screen.findByRole("img");
    expect(img.getAttribute("src")).toBe("blob:test-1");
    expect(shown[0].type).toBe(mime);
    if (mime === "image/svg+xml") expect(await svgSize(shown[0])).toEqual([String(w), String(h)]);
    else {
      const b = await bytes(shown[0]);
      if (mime === "image/png") expect([decode(b).width, decode(b).height]).toEqual([w, h]);
      else {
        expect(String.fromCharCode(...b.slice(0, 6))).toBe("GIF89a");
        expect([b[6] | (b[7] << 8), b[8] | (b[9] << 8)]).toEqual([w, h]);
      }
    }
  });

  it("image-color-inverter shows the inverted picture", async () => {
    const png = encodePng(1, 1, new Uint8Array([10, 20, 30, 255]));
    const file = new File([png as BlobPart], "in.png", { type: "image/png" });
    const result = (await COLOR_ENGINES["image-color-inverter"]({ options: {}, files: [file] } as never)) as EngineResult;
    show("image-color-inverter", "color-tools", toOutput("image-color-inverter", result));
    await screen.findByRole("img");
    expect(Array.from(decode(await bytes(shown[0])).data)).toEqual([245, 235, 225]);
  });
});

describe("cron-expression-test-case-generator table format", () => {
  it("shows a real table, not markup", async () => {
    const slug = "cron-expression-test-case-generator";
    const result = (await cronEngine(visualizationMore[slug])({
      text: "",
      options: { schedule: "30 2 * * *", scheduleZone: "UTC", count: 2, format: "table" },
    })) as EngineResult;
    show(slug, "cron-tools", toOutput(slug, result));
    const frame = screen.getByTestId("html-preview");
    expect(frame.getAttribute("sandbox")).toBe("");
    const doc = new DOMParser().parseFromString(frame.getAttribute("srcdoc")!, "text/html");
    const rows = Array.from(doc.querySelectorAll("tbody tr"), (r) => Array.from(r.querySelectorAll("td"), (c) => c.textContent));
    // 02:30 daily: two matching instants, each followed by the minute before it, which must not match.
    expect(rows).toHaveLength(4);
    expect(rows.map((r) => [r[0]!.slice(11, 16), r[2]])).toEqual([
      ["02:30", "yes"],
      ["02:29", "no"],
      ["02:30", "yes"],
      ["02:29", "no"],
    ]);
    await userEvent.click(within(screen.getByTestId("result-pane")).getByTestId("view-tab-result"));
    expect(screen.queryByTestId("html-preview")).toBeNull();
    expect(screen.getByTestId("result-pane").textContent).toContain("<table>");
  });
});
