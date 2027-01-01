import { describe, it, expect, vi, afterEach } from "vitest";

async function loadOn(hostname: string) {
  vi.resetModules();
  vi.stubGlobal("window", { location: { hostname } });
  return { media: await import("../media"), env: await import("@/config/env") };
}

describe("media and Free API URLs on another device", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("follow the page's host, including stored localhost media URLs", async () => {
    vi.stubEnv("NEXT_PUBLIC_MEDIA_URL", "http://localhost:8390");
    vi.stubEnv("NEXT_PUBLIC_FREE_API_URL", "http://localhost:8082");
    const { media, env } = await loadOn("192.168.1.20");
    expect(env.getFreeApiUrl()).toBe("http://192.168.1.20:8082");
    expect(media.mediaUrl("/media/p/a")).toBe("http://192.168.1.20:8390/media/p/a?size=o");
    expect(media.mediaUrl("http://localhost:8390/media/p/a?size=o", "sm")).toBe("http://192.168.1.20:8390/media/p/a?size=sm");
    expect(media.mediaUrl("http://localhost:9999/other.png")).toBe("http://localhost:9999/other.png");
  });

  it("stay unchanged on this computer", async () => {
    vi.stubEnv("NEXT_PUBLIC_MEDIA_URL", "http://localhost:8390");
    const { media } = await loadOn("localhost");
    expect(media.mediaUrl("/media/p/a")).toBe("http://localhost:8390/media/p/a?size=o");
  });
});
