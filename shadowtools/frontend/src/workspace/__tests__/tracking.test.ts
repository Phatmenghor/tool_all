import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { createElement } from "react";
import { DEDUPE_WINDOW_MS, isDuplicateOpen, newOpenId, resetTrackingForTests, trackToolOpen } from "../tracking/track-open";
import { useToolOpenTracking } from "../tracking/use-tool-open-tracking";

const fetchMock = vi.fn(() => Promise.resolve(new Response("{}")));

beforeEach(() => {
  resetTrackingForTests();
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("trackToolOpen", () => {
  it("sends only the slug and a uuid, once, without waiting", () => {
    expect(trackToolOpen("json-formatter")).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/api/v1/public/tool-usage/track");
    const body = JSON.parse(String(init.body));
    expect(Object.keys(body).sort()).toEqual(["openId", "toolSlug"]);
    expect(body.toolSlug).toBe("json-formatter");
    expect(body.openId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(init.keepalive).toBe(true);
  });
  it("ignores a repeat of the same tool inside the window but counts another tool and a later open", () => {
    const t0 = Date.now();
    expect(trackToolOpen("a")).toBe(true);
    expect(trackToolOpen("a")).toBe(false);
    expect(trackToolOpen("b")).toBe(true);
    expect(isDuplicateOpen("b", t0 + DEDUPE_WINDOW_MS + 50)).toBe(false);
  });
  it("never throws when the network fails", async () => {
    fetchMock.mockImplementationOnce(() => Promise.reject(new Error("offline")));
    expect(() => trackToolOpen("x")).not.toThrow();
    await Promise.resolve();
  });
  it("makes unique open ids", () => {
    expect(newOpenId()).not.toBe(newOpenId());
  });
});

describe("useToolOpenTracking", () => {
  const Probe = ({ slug, enabled }: { slug: string; enabled?: boolean }) => {
    useToolOpenTracking(slug, enabled);
    return null;
  };
  it("counts one open even when the effect runs twice (StrictMode) or the component re-renders", async () => {
    const { rerender } = render(createElement(Probe, { slug: "s1" }), { reactStrictMode: true });
    rerender(createElement(Probe, { slug: "s1" }));
    await new Promise((r) => setTimeout(r, 600));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("does nothing when disabled (admin preview)", async () => {
    render(createElement(Probe, { slug: "s2", enabled: false }));
    await new Promise((r) => setTimeout(r, 400));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
