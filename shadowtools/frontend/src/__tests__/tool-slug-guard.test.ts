import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

vi.mock("server-only", () => ({}));

const notFoundMock = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});

vi.mock("next/navigation", () => ({
  notFound: () => notFoundMock(),
}));

const serverGetMock = vi.fn();
const serverGetOptionalMock = vi.fn();
vi.mock("@/lib/api-server", () => ({
  serverGet: (...args: unknown[]) => serverGetMock(...args),
  serverGetOptional: (...args: unknown[]) => serverGetOptionalMock(...args),
}));

vi.mock("@/i18n/server", () => ({
  getLocale: async () => "en",
  getT: async () => ({ t: (k: string) => k, locale: "en" }),
}));

import { ToolPageView, toolMetadata } from "@/features/categories/components/tool-page";

describe("tool-page slug guard", () => {
  const fetchSpy = vi.fn();

  beforeEach(() => {
    notFoundMock.mockClear();
    serverGetMock.mockClear();
    serverGetOptionalMock.mockClear();
    fetchSpy.mockClear();
    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(["favicon.ico", "robots.txt", "AppleTouch.png", ".well-known", "bad_slug"])(
    "calls notFound() immediately for invalid slug %s without hitting backend",
    async (bad) => {
      await expect(toolMetadata(undefined, bad)).rejects.toThrow("NEXT_NOT_FOUND");
      await expect(ToolPageView({ toolSlug: bad })).rejects.toThrow("NEXT_NOT_FOUND");
      await expect(toolMetadata(bad, "merge-pdf")).rejects.toThrow("NEXT_NOT_FOUND");
      await expect(ToolPageView({ category: bad, toolSlug: "merge-pdf" })).rejects.toThrow("NEXT_NOT_FOUND");
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(serverGetMock).not.toHaveBeenCalled();
      expect(serverGetOptionalMock).not.toHaveBeenCalled();
      expect(notFoundMock).toHaveBeenCalledTimes(4);
    },
  );
});
