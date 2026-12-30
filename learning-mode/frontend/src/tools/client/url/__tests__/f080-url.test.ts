import { it, expect } from "vitest";
import { URL_ENGINES } from "..";
import type { TextOut } from "../../shared/report";

async function run(slug: string, text = "", options = {}) {
  return (await URL_ENGINES[slug]({ text, options })) as TextOut;
}

it.each([
  ["uri-reference", "//example.com/a   (network-path reference)", "../a?b=1         (relative reference)"],
  ["percent-encoding-reference", encodeURIComponent("café & crème"), encodeURIComponent("a/b?c")],
  ["url-canonicalization-reference", '<link rel="canonical" href="https://example.com/shoes">'],
  ["public-suffix-reference", "suffix co.uk, registrable domain example.co.uk", "suffix github.io, registrable domain me.github.io"],
  ["punycode-reference", new URL("https://bücher.example").hostname, new URL("https://münchen.de").hostname],
  ["signed-url-reference", "X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=300&X-Amz-Signature="],
  [
    "jdbc-connection-url-reference",
    "jdbc:postgresql://db.example.com:5432/shop?sslmode=verify-full",
    "jdbc:mysql://db.example.com:3306/shop?sslMode=VERIFY_IDENTITY",
  ],
  ["url-development-best-practices", "good: const u = new URL('https://api.test/search'); u.searchParams.set('q', userInput);"],
  ["rfc-3986-reference", "scheme 'https', authority 'a.test:8', path '/p', query 'q', fragment 'f'"],
  ["rfc-3987-reference", new URL("https://ខ្មែរ.example/ផ្លូវ?q=ក").href],
  ["rfc-6570-reference", "{hello} -> Hello%20World%21", "{+hello} -> Hello%20World!", "{+path}/here -> /foo/bar/here"],
])("%s worked example", async (slug, ...facts) => {
  const example = (await run(slug)).text.split("## Worked example")[1];
  for (const fact of facts) expect(example).toContain(fact);
});

it("route mappings", async () => {
  expect((await run("nginx-redirect-rule-generator", "/one -> /two 307")).text).toContain("location = /one {\n    return 307 /two;\n}");
  const page = await run("nextjs-route-generator", "/team/:member", { kind: "page" });
  expect(page.text).toContain("app/team/[member]/page.tsx");
  expect(page.text).toContain("const { member } = await params;");
  const spring = await run("spring-boot-route-generator", "DELETE /team/:member");
  expect(spring.text).toContain('@DeleteMapping("/team/{member}")');
  expect(spring.text).toContain('@PathVariable(name = "member") String member');
});

it.each([
  ["php", '$segments = ["a b"];', '$query = [["q", "x&y"]];'],
  ["spring-boot", '.pathSegment("a b")', '.queryParam("q", "x&y")'],
  ["kotlin", 'val segments = listOf("a b")', '"q" to "x&y"'],
  ["rust", 'path.extend(["a b"]);', '.append_pair("q", "x&y")'],
])("%s URL components", async (lang, path, query) => {
  const url = "https://site.test/a%20b?q=x%26y";
  const result = await run(lang + "-url-builder-code-generator", url);
  expect(result.meta.expectedOutput).toBe(url);
  // Both PHP quote styles encode these literal values identically.
  const source = lang === "php" ? result.text.replaceAll("'", '"') : result.text;
  expect(source).toContain(path);
  expect(source).toContain(query);
});

it("spring strict expansion", async () => {
  const result = await run("spring-uricomponentsbuilder-generator", "https://site.test/{id}", { values: "id=a/b c" });
  expect(result.meta.expectedOutput).toBe("https://site.test/a%2Fb%20c");
  expect(result.text).toMatch(/\.encode\(\)\s*\.buildAndExpand\(/);
});
