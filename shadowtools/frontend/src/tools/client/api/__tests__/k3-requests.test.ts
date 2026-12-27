import { afterEach, expect, it, vi } from "vitest";
import { API_ENGINES, API_TOOLS } from "..";
import { TextOut } from "../../shared/report";

const run = async (slug: string, text: string, options: Record<string, unknown> = {}) => {
  const result = await API_ENGINES[slug]({ text, options });
  expect(result).toBeInstanceOf(TextOut);
  return result as TextOut;
};

afterEach(() => vi.unstubAllGlobals());

it.each([
  ["graphql-playground", "{ __typename }", { url: "https://example.com/graphql" }, "POST https://example.com/graphql"],
  ["graphql-request-tester", "query Status { status }", { url: "https://example.org/query" }, "POST https://example.org/query"],
  ["graphql-subscription-tester", "subscription { changed }", { url: "wss://example.net/events" }, '{"type":"connection_init"}'],
  ["rest-api-idempotency-tester", "curl -X POST https://example.com/orders -d '{}'", { key: "trial-17" }, "Idempotency-Key: trial-17"],
] as const)("%s previews a request without network access by default", async (slug, input, options, expected) => {
  const fetch = vi.fn();
  const socket = vi.fn();
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("WebSocket", socket);
  const tool = API_TOOLS[slug];
  expect(tool.options.find((o) => o.name === "dryRun")?.default).toBe(true);
  const result = await run(slug, input, options);
  expect(result.text).toContain(expected);
  expect(result.meta.dryRun).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
  expect(socket).not.toHaveBeenCalled();
});

it("graphql-request-tester marks GraphQL errors even with HTTP 200 when requested", async () => {
  const responses = [
    { data: { status: null }, errors: [{ message: "status unavailable", path: ["status"] }] },
    { data: { status: null }, errors: [{ message: "status unavailable", path: ["status"] }] },
    { data: { status: "ready" } },
  ];
  const fetch = vi.fn(async () => Response.json(responses.shift()));
  vi.stubGlobal("fetch", fetch);
  const options = { url: "https://example.test/q", dryRun: false, failOnErrors: true };
  const query = "query Check { status }";
  const failed = await run("graphql-request-tester", query, options);
  expect(failed.meta).toMatchObject({ failed: true, status: 200 });
  expect(failed.text).toContain("FAIL: GraphQL response contains errors.");
  expect(failed.text).toContain("status unavailable");
  expect((await run("graphql-request-tester", query, { ...options, failOnErrors: false })).meta.failed).toBeUndefined();
  expect((await run("graphql-request-tester", query, options)).meta.failed).toBeUndefined();
  expect(fetch).toHaveBeenCalledTimes(3);
});

it.each([
  ["put-request-tester", "PUT", "replacement"],
  ["patch-request-tester", "PATCH", "edit"],
  ["delete-request-tester", "DELETE", "delete"],
  ["head-request-tester", "HEAD", "metadata"],
] as const)("%s uses its designated method and encodes the query value", async (slug, method, resource) => {
  const result = await run(slug, "", { url: `https://example.org/${resource}`, query: "name=A B", dryRun: true });
  expect(result.text).toContain(`\n  ${method} https://example.org/${resource}?name=A+B\n`);
  expect(result.meta.dryRun).toBe(true);
});
