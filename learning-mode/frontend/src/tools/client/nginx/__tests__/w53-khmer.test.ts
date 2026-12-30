import { afterEach, expect, it, vi } from "vitest";
import { NGINX_ENGINES, TOOLS } from "..";

afterEach(() => vi.unstubAllGlobals());

it("keeps the HTTP/2 probe intact in Khmer setup instructions", async () => {
  const slug = "nginx-http-2-config-generator";
  const options = Object.fromEntries(TOOLS.find((d) => d.slug === slug)!.options.map((o) => [o.name, o.default]));
  vi.stubGlobal("document", { documentElement: { lang: "km" } });
  const result = await NGINX_ENGINES[slug]({ text: "", options });
  expect((result as { text: string }).text).toContain("# សាកល្បង: curl -I --http2 https://example.com");
});
