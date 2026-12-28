/* A26: pressing Run on an untouched request tester must work offline. The options are read from the catalogue seed (V69),
 * which is what the form really holds: it has dryRun off and an example address. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { API_TOOLS } from "../index";

const seed = readFileSync(join(process.cwd(), "../backend/src/main/resources/db/migration/V69__api_tools.sql"), "utf8");

function formDefaults(slug: string): Record<string, string | number | boolean> {
  const row = seed.split("\n").find((l) => l.startsWith("SELECT ") && l.includes(`'${slug}', '`))!;
  const json = /'api', '(\{.*\})', /.exec(row)![1].replace(/''/g, "'");
  const def = JSON.parse(json) as { options: { name: string; default: string | number | boolean }[] };
  return Object.fromEntries(def.options.map((o) => [o.name, o.default]));
}

const run = async (slug: string, options: Record<string, string | number | boolean>) =>
  (await API_TOOLS[slug].run({ options, text: "", files: [] } as never)) as { text: string; meta: Record<string, unknown> };

const stubNetwork = () => {
  const fetch = vi.fn(async () => new Response('{"data":{}}', { status: 200 }));
  const socket = vi.fn(() => {
    throw new Error("socket opened");
  });
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("WebSocket", socket);
  return { fetch, socket };
};

afterEach(() => vi.unstubAllGlobals());

describe.each([
  ["graphql-playground", "POST https://api.example.com/graphql", "nothing was sent"],
  ["graphql-request-tester", "POST https://api.example.com/graphql", "nothing was sent"],
  ["graphql-subscription-tester", '"type":"subscribe"', "nothing was opened"],
  ["rest-api-idempotency-tester", "--data-raw '{\"amount\":1000}'", "nothing was sent"],
])("%s with the untouched form", (slug, shown, verdict) => {
  it("previews the request without network access", async () => {
    const { fetch, socket } = stubNetwork();
    const options = formDefaults(slug);
    expect(options.dryRun).toBe(false);
    const result = await run(slug, options);
    expect(result.text).toContain(shown);
    expect(result.text).toContain(`Dry run: ${verdict}.`);
    expect(result.text).toContain("This is the example address");
    expect(result.meta.dryRun).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
    expect(socket).not.toHaveBeenCalled();
  });
});

it("still sends to a real address", async () => {
  const { fetch } = stubNetwork();
  await run("graphql-request-tester", { ...formDefaults("graphql-request-tester"), url: "https://api.shop.test/graphql" });
  expect(fetch).toHaveBeenCalledTimes(1);
});
