import { describe, expect, it } from "vitest";
import { cropRectFromValues, cropValuesFromRect, dragCrop, fitAspect, fitScale, pinchView, zoomAt } from "../studio/image-view-math";

describe("view maths", () => {
  it("fits a wide image into the box with padding and never past the cap", () => {
    expect(fitScale({ w: 1000, h: 500 }, { w: 2000, h: 500 })).toBeCloseTo(0.47, 2);
    expect(fitScale({ w: 1000, h: 1000 }, { w: 10, h: 10 })).toBe(6);
  });
  it("keeps the point under the cursor fixed when zooming", () => {
    const v = zoomAt({ scale: 1, x: 10, y: -20 }, 2, 100, 50);
    expect((100 - v.x) / v.scale).toBeCloseTo(90);
    expect((50 - v.y) / v.scale).toBeCloseTo(70);
  });
  it("pinch scales by the finger distance ratio", () => {
    const v = pinchView({ scale: 1, x: 0, y: 0 }, [-50, 0], [50, 0], [-100, 0], [100, 0]);
    expect(v.scale).toBeCloseTo(2);
  });
});

describe("crop box", () => {
  const bounds = { w: 400, h: 300 };
  const start = { x: 100, y: 100, w: 100, h: 100 };
  it("moves inside the image", () => {
    expect(dragCrop("move", start, 1000, -1000, bounds, null)).toEqual({ x: 300, y: 0, w: 100, h: 100 });
  });
  it("resizes freely and stops at the image edge and the minimum", () => {
    expect(dragCrop("se", start, 1000, 1000, bounds, null)).toEqual({ x: 100, y: 100, w: 300, h: 200 });
    const r = dragCrop("nw", start, 1000, 1000, bounds, null, 4);
    expect(r.w).toBe(4);
    expect(r.h).toBe(4);
  });
  it("keeps the aspect on a corner and on an edge", () => {
    const c = dragCrop("se", start, 60, 0, bounds, 2, 4);
    expect(c.w / c.h).toBeCloseTo(2);
    expect(c.x).toBe(100);
    const e = dragCrop("e", start, 50, 0, bounds, 2, 4);
    expect(e.w / e.h).toBeCloseTo(2);
    expect(e.y + e.h / 2).toBeCloseTo(150);
    const n = dragCrop("n", start, -40, -40, bounds, 1, 4);
    expect(n.w / n.h).toBeCloseTo(1);
    expect(n.y + n.h).toBeCloseTo(200);
  });
  it("fits an aspect preset inside the current box", () => {
    expect(fitAspect({ x: 0, y: 0, w: 400, h: 300 }, 1, bounds)).toEqual({ x: 50, y: 0, w: 300, h: 300 });
  });
  it("converts between option values and pixels in both units", () => {
    const img = { w: 400, h: 200 };
    const rect = cropRectFromValues({ unit: "percent", x: 25, y: 50, width: 50, height: 50 }, img);
    expect(rect).toEqual({ x: 100, y: 100, w: 200, h: 100 });
    expect(cropValuesFromRect(rect, "percent", img)).toEqual({ x: 25, y: 50, width: 50, height: 50 });
    expect(cropValuesFromRect(rect, "pixels", img)).toEqual({ x: 100, y: 100, width: 200, height: 100 });
    expect(cropRectFromValues({ unit: "pixels" }, img)).toEqual({ x: 0, y: 0, w: 400, h: 200 });
  });
});
