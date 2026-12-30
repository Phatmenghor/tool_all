import { expect, it } from "vitest";
import { URL_ENGINES } from "..";
import { TextOut } from "../../shared/report";

const run = async (slug: string, text: string, options: Record<string, unknown> = {}) => URL_ENGINES[slug]({ text, options });

it.each([
  ["domain-name-extractor", "https://FILES.Example.NET:8443/a", {}, { host: "files.example.net", unicodeHost: "files.example.net" }],
  ["root-domain-extractor", "https://docs.archive.example.co.uk/p", {}, { rootDomain: "example.co.uk", nameLabel: "example" }],
  ["top-level-domain-extractor", "https://store.example.com.au/", {}, { tld: "au", publicSuffix: "com.au" }],
  [
    "public-suffix-detector",
    "docs.project.github.io",
    { privateDomains: true },
    { publicSuffix: "github.io", section: "private", registrableDomain: "project.github.io" },
  ],
  [
    "internationalized-domain-name-inspector",
    "https://café.example/",
    {},
    { ascii: "xn--caf-dma.example", unicode: "café.example", isInternationalized: true },
  ],
  [
    "utm-parameter-extractor",
    "https://example.net/offer?utm_source=Daily+Mail&id=4#top",
    {},
    { utm: { utm_source: "Daily Mail" }, otherParameters: { id: "4" }, cleanUrl: "https://example.net/offer?id=4#top" },
  ],
  ["utm-parameter-validator", "https://example.org/?utm_source=a&utm_medium=email&utm_campaign=may", {}, { result: "pass", errors: [] }],
  [
    "utm-parameter-validator",
    "https://example.org/?utm_source=a&utm_source=b&utm_medium=email",
    {},
    { result: "fail", errors: ["missing utm_campaign", "utm_source is repeated 2 times"] },
  ],
  [
    "tracking-parameter-detector",
    "https://example.org/start?id=6&msclkid=demo",
    {},
    { count: 1, trackingParameters: [{ name: "msclkid", vendor: "microsoft" }] },
  ],
] as const)("%s returns the expected details for %s", async (slug, input, options, expected) => {
  const result = await run(slug, input, options);
  if (slug === "utm-parameter-extractor" || slug === "tracking-parameter-detector") {
    expect(result).toMatchObject({ results: [expected] });
  } else {
    expect(result).toMatchObject(expected);
  }
});

it("domain-name-comparison distinguishes ASCII normalization from a Unicode spelling", async () => {
  expect(await run("domain-name-comparison", "SECURE.EXAMPLE.COM.", { other: "secure.example.com" })).toMatchObject({
    relation: "same name (case or trailing dot differs)",
    equalAfterNormalization: true,
  });
  expect(await run("domain-name-comparison", "café.example", { other: "xn--caf-dma.example" })).toMatchObject({
    relation: "same name, Unicode versus Punycode spelling",
    equalAfterNormalization: true,
  });
});

it.each([
  [
    "domain-list-extractor",
    "img.example.com, docs.example.org, img.example.com",
    { withCounts: true },
    "docs.example.org\t1\nimg.example.com\t2\n",
  ],
  [
    "domain-list-duplicate-remover",
    "www.A.example.net\na.example.net.\nb.example.org",
    { ignoreWww: true, output: "normalized" },
    "a.example.net\nb.example.org\n",
  ],
  [
    "utm-url-builder",
    "https://example.org/books?x=1#s",
    { source: "Book Club", spaces: "percent" },
    "https://example.org/books?x=1&utm_source=book%20club#s\n",
  ],
  [
    "utm-campaign-url-generator",
    "https://example.org/events",
    { channels: "mail:email\nmain:social", campaign: "June" },
    "https://example.org/events?utm_source=mail&utm_medium=email&utm_campaign=june\nhttps://example.org/events?utm_source=main&utm_medium=social&utm_campaign=june\n",
  ],
  ["utm-parameter-generator", "", { source: "Café", spaces: "plus", lowercase: false, term: "a b" }, "utm_source=Caf%C3%A9&utm_term=a+b\n"],
  [
    "utm-parameter-editor",
    "https://example.org/shops?source=a%20b&x=1#t",
    { rename: "source=utm_source", remove: "x" },
    "https://example.org/shops?utm_source=a%20b#t\n",
  ],
  [
    "utm-parameter-remover",
    "https://example.net/p?x=1&utm_content=t&utm_source=y#top",
    { keep: "utm_source" },
    "https://example.net/p?x=1&utm_source=y#top\n",
  ],
  [
    "google-analytics-campaign-url-builder",
    "https://example.org/music",
    { source: "Search", medium: "cpc", campaign: "summer", creative_format: "banner" },
    "https://example.org/music?utm_source=search&utm_medium=cpc&utm_campaign=summer&utm_creative_format=banner\n",
  ],
  [
    "social-media-campaign-url-builder",
    "https://example.net/live",
    { network: "linkedin", kind: "paid", campaign: "launch" },
    "https://example.net/live?utm_source=linkedin&utm_medium=paid-social&utm_campaign=launch\n",
  ],
  [
    "email-campaign-url-builder",
    "https://example.net/about#team",
    { source: "Team", campaign: "Welcome", content: "footer" },
    "https://example.net/about?utm_source=team&utm_medium=email&utm_campaign=welcome&utm_content=footer#team\n",
  ],
  [
    "referral-link-generator",
    "https://example.org/join?plan=basic",
    { codes: "A+B\nX Y", param: "invite" },
    "https://example.org/join?plan=basic&invite=A%2BB\nhttps://example.org/join?plan=basic&invite=X%20Y\n",
  ],
  ["facebook-tracking-parameter-remover", "https://example.org/f?fbclid=10&gclid=20#h", {}, "https://example.org/f?gclid=20#h\n"],
  [
    "google-tracking-parameter-remover",
    "https://example.org/g?gclid=10&utm_source=search&fbclid=20",
    {},
    "https://example.org/g?fbclid=20\n",
  ],
  ["microsoft-tracking-parameter-remover", "https://example.org/m?msclkid=7&gclid=8", {}, "https://example.org/m?gclid=8\n"],
] as const)("%s produces the exact output for %s", async (slug, input, options, expected) => {
  const result = await run(slug, input, options);
  expect(result).toBeInstanceOf(TextOut);
  expect((result as TextOut).text).toBe(expected);
});

it("utm-url-builder preserves fragments in a large list", async () => {
  const paths = Array.from({ length: 1024 }, (_, i) => `https://example.org/${i}#here`);
  const result = (await run("utm-url-builder", paths.join("\n"), { source: "weekly" })) as TextOut;
  expect(result.text.trimEnd().split("\n")).toEqual(paths.map((path) => path.replace("#here", "?utm_source=weekly#here")));
  await expect(run("utm-url-builder", "", { source: "weekly" })).rejects.toThrow();
});
