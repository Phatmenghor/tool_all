import { describe, expect, it } from "vitest";
import { parseCurl, toCurl, shq, parseHttpMessage, httpMessageToSpec, toRawHttp, parseAnyRequest } from "../core/request";
import { classifyHost } from "../core/send";

describe("curl parser and writer", () => {
  it("parses a typical JSON POST", () => {
    const s = parseCurl(
      `curl -X POST 'https://api.example.com/v1/users?x=1' -H 'Content-Type: application/json' -H "Authorization: Bearer abc" -d '{"name":"A b"}'`,
    );
    expect(s.method).toBe("POST");
    expect(s.url).toBe("https://api.example.com/v1/users?x=1");
    expect(s.headers).toHaveLength(2);
    expect(s.body).toEqual({ kind: "json", text: '{"name":"A b"}' });
  });
  it("handles clusters, continuation, -u, --data-urlencode and -G", () => {
    const s = parseCurl("curl -sSL -u bob:pw \\\n  -G --data-urlencode 'q=a b&c' https://x.test/search");
    expect(s.opts.followRedirects).toBe(true);
    expect(s.auth).toEqual({ type: "basic", user: "bob", pass: "pw" });
    expect(s.url).toBe("https://x.test/search?q=a%20b%26c");
    expect(s.method).toBe("GET");
  });
  it("never evaluates substitutions and stops at shell operators", () => {
    const s = parseCurl("curl https://x.test/$(rm -rf /) ; echo hi");
    expect(s.warnings.join(" ")).toContain("Shell operator");
    const t = parseCurl('curl -H "X: $(id)" https://x.test');
    expect(t.headers[0].value).toBe("$(id)");
    expect(t.warnings.join(" ")).toContain("NOT executed");
  });
  it("rejects non-curl, unterminated quotes", () => {
    expect(() => parseCurl("wget https://x")).toThrow();
    expect(() => parseCurl("curl 'https://x")).toThrow();
  });
  it("round trips through toCurl and shq is injection safe", () => {
    const evil = `a'; rm -rf / #"$(x)\``;
    const s = parseCurl(`curl -X PUT https://x.test/a -H ${shq("X-Evil: " + evil)} --data-raw ${shq(evil)}`);
    const again = parseCurl(toCurl(s));
    expect(again.headers[0].value).toBe(evil);
    expect(again.body.text).toBe(evil);
    expect(again.method).toBe("PUT");
  });
  it("handles multipart", () => {
    const s = parseCurl("curl -F 'file=@a.png;type=image/png' -F name=Bob https://x.test/up");
    expect(s.body.kind).toBe("multipart");
    expect(s.body.fields?.[0]).toMatchObject({ name: "file", file: "a.png", contentType: "image/png" });
    expect(toCurl(s)).toContain("-F 'file=@a.png;type=image/png'");
  });
  it("redacts secrets", () => {
    const s = parseCurl("curl -H 'Authorization: Bearer topsecret' -u a:pw https://x.test");
    expect(toCurl(s, { redact: true })).not.toContain("topsecret");
    expect(toCurl(s, { redact: true })).not.toContain(":pw");
  });
});

describe("raw http", () => {
  it("parses and rewrites a request", () => {
    const m = parseHttpMessage('POST /v1/x?y=1 HTTP/1.1\r\nHost: api.test\r\nContent-Type: application/json\r\n\r\n{"a":1}');
    expect(m.kind).toBe("request");
    const spec = httpMessageToSpec(m);
    expect(spec.url).toBe("https://api.test/v1/x?y=1");
    expect(toRawHttp(spec)).toContain("Host: api.test");
    expect(parseAnyRequest(JSON.stringify({ method: "get", url: "https://a.test" })).method).toBe("GET");
  });
  it("parses a response", () => {
    const m = parseHttpMessage("HTTP/2 404 Not Found\nServer: x\n\nnope");
    expect(m).toMatchObject({ kind: "response", status: 404, reason: "Not Found" });
  });
});

describe("target classification", () => {
  it("flags private ranges", () => {
    expect(classifyHost("127.0.0.1")).toBe("loopback");
    expect(classifyHost("10.1.2.3")).toBe("private");
    expect(classifyHost("169.254.169.254")).toBe("metadata");
    expect(classifyHost("example.com")).toBe("public");
    expect(classifyHost("fd00::1")).toBe("private");
  });
});
