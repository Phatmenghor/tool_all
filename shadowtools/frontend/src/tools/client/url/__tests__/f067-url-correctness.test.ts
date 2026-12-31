/* F067: edge-case correctness for URL/domain/git/file tools against node WHATWG URL, node:url, node:path and hand answers. */
import { domainToASCII, domainToUnicode, pathToFileURL, fileURLToPath } from "node:url";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const C = "url-tools" as const;
const R = (slug: string, text: string, options: Record<string, unknown> = {}) => run(C, slug, { input: text, ...options }, text);
const rejects = async (slug: string, text: string, options: Record<string, unknown> = {}) => {
  let err: unknown;
  try {
    await R(slug, text, options);
  } catch (e) {
    err = e;
  }
  expect(err, `${slug} must reject`).toBeDefined();
};

kat(C, "domain-name-normalizer", "node url.domainToASCII + lowercase/www/trailing-dot", async () => {
  const inputs = ["WWW.Example.COM.", "bücher.example", "XN--BCHER-KVA.example", "日本語.jp"];
  const r = await R("domain-name-normalizer", inputs.join("\n"));
  expect(r.total).toBe(inputs.length);
  expect(r.results.map((x: any) => x.ascii)).toEqual([
    "www.example.com",
    domainToASCII("bücher.example"),
    "xn--bcher-kva.example",
    domainToASCII("日本語.jp"),
  ]);
  expect(r.results[0].normalized).toBe("www.example.com");
  await rejects("domain-name-normalizer", "");
});

kat(C, "domain-name-extractor", "WHATWG new URL().hostname", async () => {
  const inputs = ["https://user@sub.Example.co.uk:8080/p?q", "mailto:a@b.org", "ftp://[::1]/x"];
  const r = await R("domain-name-extractor", inputs.join("\n"));
  expect(r.results[0].host).toBe(new URL(inputs[0]).hostname);
  expect(r.results[1].host).toBe("b.org");
  expect(r.results[2].host).toBe(new URL(inputs[2]).hostname.replace(/[[\]]/g, ""));
  await rejects("domain-name-extractor", "");
});

kat(C, "domain-list-duplicate-remover", "Set of lowercase, dot- and www-stripped names, order kept", async () => {
  const out = await R("domain-list-duplicate-remover", "a.com\nA.com.\nwww.a.com\nb.com\n\n");
  expect(out.trim().split("\n")).toEqual(["a.com", "www.a.com", "b.com"]);
});

kat(C, "domain-list-extractor", "regex domain scan, unique sorted, unknown TLD dropped", async () => {
  const out = await R("domain-list-extractor", "visit foo.com and bar.org, foo.com; also x.invalidtld");
  expect(out.trim().split("\n")).toEqual(["bar.org", "foo.com"]);
});

kat(C, "domain-name-comparison", "node domainToASCII equality; empty rejected", async () => {
  const r = await R("domain-name-comparison", "www.Example.com", { other: "example.com", privateDomains: false });
  expect(r.equalAfterNormalization).toBe(false);
  expect(r.equalIgnoringWww).toBe(true);
  const i = await R("domain-name-comparison", "Bücher.example.", { other: domainToASCII("bücher.example"), privateDomains: false });
  expect(i.equalAfterNormalization).toBe(true);
  const d = await R("domain-name-comparison", "example.com", { other: "example.org", privateDomains: false });
  expect(d.equalAfterNormalization).toBe(false);
  await rejects("domain-name-comparison", "example.com", { other: "" });
});

kat(C, "duplicate-url-detector", "hand-grouped equivalents (slash, www, case, tracking, http)", async () => {
  const r = await R(
    "duplicate-url-detector",
    "https://example.com/a/\nhttp://www.example.com/A?utm_source=x\nhttps://example.com/a\nhttps://example.com/b",
  );
  expect(r.urls).toBe(4);
  expect(r.duplicateGroups).toBe(1);
  expect(r.redundantUrls).toBe(2);
  expect(r.uniqueAddresses).toBe(2);
});

kat(C, "duplicate-content-url-analyzer", "hand grouping of page=1, m. and fbclid variants", async () => {
  const r = await R(
    "duplicate-content-url-analyzer",
    "https://example.com/p?page=1\nhttps://example.com/p\nhttps://m.example.com/p?fbclid=1\nhttps://example.com/other",
  );
  expect(r.candidateGroups).toBe(1);
  expect(r.affectedUrls).toBe(3);
  expect(r.groups[0].urls.map((u: any) => u.url)).toContain("https://m.example.com/p?fbclid=1");
});

const strip = (url: string, drop: (k: string) => boolean) => {
  const u = new URL(url);
  for (const k of [...u.searchParams.keys()]) if (drop(k)) u.searchParams.delete(k);
  return u.toString();
};
kat(C, "facebook-tracking-parameter-remover", "URLSearchParams.delete of Meta ids only", async () => {
  const u = "https://e.com/?fbclid=1&a=2&utm_source=x&igsh=3";
  const out = (await R("facebook-tracking-parameter-remover", `${u}\nnot url`)).split("\n");
  expect(out[0]).toBe(strip(u, (k) => k === "fbclid" || k === "igsh"));
  expect(out[1]).toBe("not url");
});
kat(C, "google-tracking-parameter-remover", "URLSearchParams.delete of Google/UTM only", async () => {
  const u = "https://e.com/?gclid=1&a=2&utm_source=x&fbclid=3&_ga=5";
  const out = (await R("google-tracking-parameter-remover", u)).split("\n")[0];
  expect(out).toBe(strip(u, (k) => k === "gclid" || k === "_ga" || k.startsWith("utm_")));
});

kat(C, "hreflang-url-validator", "ISO 3166-1: GB valid, UK invalid", async () => {
  const r = await R("hreflang-url-validator", "en-UK https://e.com/\nen-GB https://e.com/gb\nxx-YY https://e.com/z");
  expect(r.results.map((x: any) => x.issues.length === 0)).toEqual([false, true, false]);
  await rejects("hreflang-url-validator", "");
});

kat(C, "internationalized-domain-name-inspector", "node domainToASCII/Unicode and Buffer.byteLength", async () => {
  for (const d of ["bücher.example", "日本語.jp", "plain.com"]) {
    const r = await R("internationalized-domain-name-inspector", d);
    expect(r.ascii).toBe(domainToASCII(d));
    expect(domainToUnicode(r.ascii)).toBe(r.unicode);
    expect(r.bytesUtf8).toBe(Buffer.byteLength(d));
    expect(r.isInternationalized).toBe(d !== "plain.com");
  }
  const m = await R("internationalized-domain-name-inspector", "pаypal.com"); // Cyrillic a
  expect(m.scripts.length).toBeGreaterThan(1);
  await rejects("internationalized-domain-name-inspector", "");
});

kat(C, "internal-link-extractor", "WHATWG URL host comparison", async () => {
  const html = '<a href="/a">x</a><a href="https://other.com/b">y</a><a href="#f">z</a><a href="https://sub.e.com/c">w</a>';
  const r = await R("internal-link-extractor", html, {
    baseUrl: "https://e.com/",
    subdomainsInternal: true,
    anchorsOnly: true,
    unique: false,
  });
  const urls = (r.links as any[]).map((l) => l.url);
  expect(urls).toContain(new URL("/a", "https://e.com/").href);
  expect(urls).toContain("https://sub.e.com/c");
  expect(urls.some((u: string) => u.includes("other.com"))).toBe(false);
  await rejects("internal-link-extractor", html, { baseUrl: "not a url" });
});
kat(C, "external-link-extractor", "WHATWG URL host comparison, mailto excluded", async () => {
  const html = '<a href="/a">x</a><a href="https://other.com/b">y</a><a href="mailto:a@b.c">z</a>';
  const r = await R("external-link-extractor", html, {
    baseUrl: "https://e.com/",
    subdomainsInternal: true,
    anchorsOnly: true,
    unique: false,
  });
  expect((r.links as any[]).map((l) => l.url)).toEqual(["https://other.com/b"]);
  await rejects("external-link-extractor", html, { baseUrl: "" });
});

kat(C, "file-uri-builder", "node pathToFileURL (POSIX) and RFC 8089 hand answer (Windows)", async () => {
  const p = "/tmp/a b/é#1.txt";
  const r = await R("file-uri-builder", p);
  expect(r.results[0].uri).toBe(pathToFileURL(p).href);
  const w = await R("file-uri-builder", "C:\\Users\\a b\\f.txt");
  expect(w.results[0].uri).toBe("file:///C:/Users/a%20b/f.txt");
});
kat(C, "file-uri-parser", "node fileURLToPath round-trip", async () => {
  const p = "/tmp/a b/é#1.txt";
  const r = await R("file-uri-parser", pathToFileURL(p).href);
  expect(r.results[0].valid).toBe(true);
  expect(r.results[0].posixPath).toBe(fileURLToPath(pathToFileURL(p)));
  const bad = await R("file-uri-parser", "http://x/y");
  expect(bad.results[0].valid).toBe(false);
});

kat(C, "git-https-to-ssh-url-converter", "hand scp/ssh forms; credentials stripped; reparsed by WHATWG", async () => {
  const r = await R("git-https-to-ssh-url-converter", "https://tok:pw@github.com/o/r.git\nhttps://gitlab.com/g/s/p");
  expect(r.results[0].sshScp).toBe("git@github.com:o/r.git");
  expect(new URL(r.results[0].sshUrl).host).toBe("github.com");
  expect(JSON.stringify(r)).not.toContain("pw@");
  expect(r.results[1].sshScp).toBe("git@gitlab.com:g/s/p.git");
});
kat(C, "git-ssh-to-https-url-converter", "hand answers, https reparsed by WHATWG", async () => {
  const r = await R("git-ssh-to-https-url-converter", "git@github.com:o/r.git\nssh://git@host.com:2222/a/b.git");
  expect(r.results[0].https).toBe("https://github.com/o/r.git");
  expect(new URL(r.results[1].https).pathname).toBe("/a/b.git");
});
kat(C, "git-repository-url-converter", "all four forms agree on host/path", async () => {
  const r = (await R("git-repository-url-converter", "git@github.com:o/r.git")).results[0];
  expect(new URL(r.https).pathname).toBe("/o/r.git");
  expect(r.sshScp).toBe("git@github.com:o/r.git");
  expect(r.gitProtocol).toBe("git://github.com/o/r.git");
});

kat(C, "ftp-url-builder", "WHATWG URL reparse of built ftp URL", async () => {
  const r = await run(C, "ftp-url-builder", { host: "h.com", user: "u", path: "/a b" }, "");
  const u = new URL(r.url);
  expect(u.protocol).toBe("ftp:");
  expect(u.hostname).toBe("h.com");
  expect(decodeURIComponent(u.pathname)).toBe("/a b");
});

kat(C, "docker-registry-url-parser", "OCI distribution reference grammar by hand", async () => {
  const d = "sha256:" + "a".repeat(64);
  const r = await R("docker-registry-url-parser", `ghcr.io/o/r:1.2@${d}\nubuntu\nlocalhost:5000/x/y:t\nBAD//ref`);
  const x = r.results;
  expect([x[0].registry, x[0].repository, x[0].tag, x[0].digest]).toEqual(["ghcr.io", "o/r", "1.2", d]);
  expect([x[1].registry, x[1].repository, x[1].tag]).toEqual(["docker.io", "library/ubuntu", "latest"]);
  expect([x[2].registry, x[2].repository, x[2].tag]).toEqual(["localhost:5000", "x/y", "t"]);
  expect(x[3].valid).toBe(false);
});

kat(C, "empty input is rejected by generators", "hand: required-field validation", async () => {
  for (const s of ["custom-url-generator", "hreflang-url-generator", "dynamic-route-generator", "express-route-generator"])
    await rejects(s, "");
  await rejects("email-campaign-url-builder", "");
  await rejects("google-analytics-campaign-url-builder", "");
  await rejects("dynamic-url-generator", "");
});
