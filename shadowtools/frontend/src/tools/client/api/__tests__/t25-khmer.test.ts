/* T25: remaining prose lines of the API tools in Khmer; English stays byte-identical. */
import { afterEach, describe, expect, it } from "vitest";
import { khApiLine } from "../core/kh";

const KHMER = /[\u1780-\u17ff]/;
const setLang = (l: string) => document.documentElement.setAttribute("lang", l);
afterEach(() => setLang("en"));

const LINES = [
  "Never reuse a nonce.",
  "- [ ] Rate limiting and quotas per client; 429 with Retry-After; cost limits on expensive queries.",
  "Keep nonces for at least window + skew = 330 s (they are stored for exactly that long above).",
  "Properties without example: id, currency, note.",
  "Used by operations: GET /orders, POST /orders",
  "Encoded body (51 bytes): grant_type=password&username=ada",
  "When to use 404: The resource does not exist (or must not be revealed).",
  "Welch t (mean): -14.31 (likely a real difference in the mean)",
  "Local file for the cURL command: head -c 8192 /dev/zero > test-upload.txt",
];

describe("T25 API Khmer tail", () => {
  it.each(LINES)("%s", (line) => {
    setLang("km");
    const km = khApiLine(line);
    expect(km).toMatch(KHMER);
    expect(km).not.toBe(line);
  });
  it("keeps identifiers and numbers", () => {
    setLang("km");
    expect(khApiLine("Used by operations: GET /orders, POST /orders")).toContain("GET /orders, POST /orders");
    expect(khApiLine("Keep nonces for at least window + skew = 330 s (they are stored for exactly that long above).")).toContain("330");
  });
});
