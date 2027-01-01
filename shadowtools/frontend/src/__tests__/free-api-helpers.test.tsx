import { expect, it } from "vitest";
import { buildCurl, remaining } from "@/features/free-api/components/ui";

it("builds a runnable cURL command and escapes single quotes for the shell", () => {
  const curl = buildCurl({
    method: "POST",
    url: "http://h/p?a=1",
    headers: [["X-API-Key", "k"]],
    body: '{"name":"O\'Neil"}',
  });
  expect(curl).toBe("curl -X POST 'http://h/p?a=1' \\\n  -H 'X-API-Key: k' \\\n  --data-raw '{\"name\":\"O'\\''Neil\"}'");
});

it("sends no header or body that was not given", () => {
  expect(buildCurl({ method: "GET", url: "http://h/p", headers: [] })).toBe("curl -X GET 'http://h/p'");
});

it("formats remaining hours", () => {
  expect([remaining(-3), remaining(23.9), remaining(24), remaining(49)]).toEqual(["0 h", "23 h", "1 d", "2 d 1 h"]);
});
