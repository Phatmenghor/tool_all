import { expect, it } from "vitest";
import { URL_ENGINES } from "..";
import { TextOut } from "../../shared/report";

// Search terms paired with facts, spellings or syntax from the relevant formats.
const cases = [
  ["uri-reference", "reference", /relative/i],
  ["urn-reference", "namespace", /urn:/i],
  ["url-structure-reference", "origin", /scheme.*host.*port/i],
  ["url-scheme-reference", "special", /https/i],
  ["url-protocol-reference", "websocket", /wss/i],
  ["url-hostname-reference", "ipv6", /bracket|\[::/i],
  ["url-port-reference", "default", /443/],
  ["url-path-reference", "dot", /\.\./],
  ["url-query-parameter-reference", "plus", /space/i],
  ["url-fragment-reference", "server", /#|request/i],
  ["percent-encoding-reference", "double", /%25/],
  ["url-reserved-characters-reference", "delimiter", /[?#]/],
  ["url-unreserved-characters-reference", "unreserved", /~/],
  ["absolute-and-relative-url-reference", "resolution", /base/i],
  ["url-normalization-reference", "default port", /80|443/],
  ["url-canonicalization-reference", "sitemap", /canonical/i],
  ["url-template-reference", "operators", /\{\?|\{\+/],
  ["url-pattern-reference", "wildcard", /\*/],
  ["url-redirect-reference", "permanent", /301/],
  ["domain-name-reference", "reserved", /example\.(com|org|net)/i],
  ["public-suffix-reference", "suffix", /co\.uk/],
  ["punycode-reference", "label", /xn--/i],
  ["internationalized-domain-name-reference", "in a url", /unicode/i],
  ["utm-parameter-reference", "source", /utm_medium/],
  ["url-shortening-reference", "302", /301|temporary/i],
  ["signed-url-reference", "expiry", /time|expir/i],
  ["deep-link-reference", "fallback", /web|browser/i],
  ["jdbc-connection-url-reference", "postgresql", /jdbc:postgresql/],
  ["url-security-reference", "tokens", /Referrer-Policy/],
  ["url-seo-best-practices", "sitemap", /301 redirect/],
  ["url-development-best-practices", "encode", /encode|percent/i],
  ["rfc-3986-reference", "abnf", /scheme.*hier-part/i],
  ["rfc-3987-reference", "IRI to URI", /utf-8/i],
  ["rfc-6570-reference", "undefined", /omit|skip/i],
  ["whatwg-url-standard-reference", "apis", /URL\.canParse/],
] as const;

it.each(cases)("%s renders a known fact about %s", async (slug, query, fact) => {
  const result = (await URL_ENGINES[slug]({ text: query, options: {} })) as TextOut;
  const sections = result.text.split("\n").filter((line) => line.startsWith("## ") && line !== "## References");
  expect(sections.length).toBeGreaterThan(0);
  expect(result.meta.sections).toBe(sections.length);
  expect(
    result.text
      .split(/\n## References\n/)[0]
      .split("\n")
      .slice(4)
      .join("\n"),
  ).toMatch(fact);
  expect(result.text).not.toContain("## Worked example");
});

it("url-structure-reference displays a worked example for empty input and rejects long filters", async () => {
  const slug = "url-structure-reference";
  const result = (await URL_ENGINES[slug]({ text: "", options: {} })) as TextOut;
  expect(result.text).toContain("## Worked example");
  await expect(async () => URL_ENGINES[slug]({ text: "x".repeat(101), options: {} })).rejects.toThrow(/longer than 100/);
});
