import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { CategoryIcon } from "@/components/site/category-icon";
import type { ToolDefinitionJson } from "@/types/catalog";
import { devGroupOf } from "@/lib/dev-tools";
import { fileGroupOf } from "@/lib/file-tools";
import { imageGroupOf } from "@/lib/image-tools";
import { textGroupOf } from "@/lib/text-tools";
import { officeGroupOf } from "@/lib/office-tools";
import { dataGroupOf } from "@/lib/data-tools";
import { qrGroupOf } from "@/lib/qr-tools";
import { calcGroupOf } from "@/lib/calc-tools";
import { timeGroupOf } from "@/lib/time-tools";
import { unitGroupOf } from "@/lib/unit-tools";
import { randomGroupOf } from "@/lib/random-tools";
import { colorGroupOf } from "@/lib/color-tools";
import { fontGroupOf } from "@/lib/font-tools";
import { extraToolOf } from "@/lib/extra-tools";
import { VIDEO_GROUPS, VIDEO_TOOL_SLUGS, videoExtraKey, videoGroupOf } from "@/lib/video-tools";
import { toolVisual } from "@/lib/tool-visual";

const SLUGS = Object.values(VIDEO_GROUPS).flat();
const KHMER = /[ក-៿]/;
const def = (over: Partial<ToolDefinitionJson> = {}): ToolDefinitionJson => ({ files: null, options: [{ name: "n", label: "Number", type: "number", default: 5, min: 1, max: 100 }], output: "json", ...over });

describe("Video Tools classification", () => {
  it("has exactly 25 unique slugs in the right groups", () => {
    expect(SLUGS).toHaveLength(25);
    expect(new Set(SLUGS).size).toBe(25);
    expect(VIDEO_TOOL_SLUGS.size).toBe(25);
    expect(Object.fromEntries(Object.entries(VIDEO_GROUPS).map(([g, s]) => [g, s.length]))).toEqual({"convert": 3, "edit": 19, "export": 3});
  });

  it("never overlaps another suite", () => {
    for (const slug of SLUGS) {
      for (const f of [imageGroupOf, devGroupOf, textGroupOf, fileGroupOf, officeGroupOf, dataGroupOf, qrGroupOf, calcGroupOf, timeGroupOf, unitGroupOf, randomGroupOf, colorGroupOf, fontGroupOf]) expect(f(slug), slug).toBeNull();
      expect(extraToolOf(slug)?.ns, slug).toBe("video");
      expect(videoGroupOf(slug), slug).toBeTruthy();
    }
    expect(videoGroupOf("merge-pdf")).toBeNull();
    expect(videoExtraKey("video-format-converter")).toBe("videoFormatConverter");
  });
});

describe("Video Tools icons", () => {
  it("gives every tool an icon and a gradient", () => {
    const icons = new Set<unknown>();
    for (const slug of SLUGS) {
      const v = toolVisual(slug);
      expect(v.Icon, slug).toBeTruthy();
      expect(v.gradient).toContain("linear-gradient");
      icons.add(v.Icon);
    }
    expect(icons.size).toBeGreaterThanOrEqual(12);
    expect(toolVisual("merge-pdf").Icon).toBe(toolVisual("combine-pdf").Icon);
  });

  it("shows the category icon", () => {
    const { container } = render(<CategoryIcon name="Video" />);
    expect(container.querySelector("svg")?.getAttribute("class")).not.toContain("lucide-wrench");
  });

  it("sets video-speed-changer default speed to 1x with a sound choice, and keeps only the common GIF options", () => {
    const specPath = resolve(__dirname, "../../../shadowtools-backend/src/main/resources/catalog/video-tools.json");
    expect(existsSync(specPath)).toBe(true);
    const catalog = JSON.parse(readFileSync(specPath, "utf8")) as { slug: string; definition: { options: { name: string; default?: unknown; min?: number; max?: number }[] } }[];
    const speedTool = catalog.find((t) => t.slug === "video-speed-changer");
    expect(speedTool).toBeTruthy();
    const byName = Object.fromEntries(speedTool!.definition.options.map((o) => [o.name, o]));
    expect(byName.speed).toMatchObject({ default: 1, min: 0.25, max: 4 });
    expect(byName.audio.default).toBe("keep");
    expect(Object.keys(byName)).toEqual(["speed", "audio"]);

    const gifTool = catalog.find((t) => t.slug === "video-to-gif-converter");
    expect(gifTool).toBeTruthy();
    const gifByName = Object.fromEntries(gifTool!.definition.options.map((o) => [o.name, o]));
    expect(gifByName.start.default).toBe("0:00");
    expect(gifByName.duration).toMatchObject({ default: 5, min: 0.5, max: 30 });
    expect(gifByName.fps).toMatchObject({ default: 12, min: 1, max: 30 });
    expect(gifByName.width).toMatchObject({ default: 480, min: 64, max: 1080 });
    expect(gifByName.preset.default).toBe("custom");
    expect(gifByName.crop.default).toBe("original");
    expect(Object.keys(gifByName)).toEqual(["start", "duration", "preset", "width", "fps", "crop", "loop", "boomerang"]);
    expect(gifByName.loop.default).toBe(true);
    expect(gifByName.boomerang.default).toBe(false);
  });
});

