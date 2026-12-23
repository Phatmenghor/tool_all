import { describe, expect, it } from "vitest";
import { applyRewrites, collectLocations, compileNginxRegex, matchLocation, normalizeUri } from "../tools/testers";
import { apr1, shaHash } from "../htpasswd";

const CONF = `server {
  location = / { }
  location / { }
  location /static/ { }
  location ^~ /images/ { }
  location ~* \\.(png|jpe?g)$ { }
  location ~ ^/api/v[0-9]+/ { }
  location /api/ { }
}`;

describe("location matching", () => {
  const locs = collectLocations(CONF);
  const pick = (u: string) => matchLocation(locs, u).match?.pattern;
  it("follows nginx precedence", () => {
    expect(pick("/")).toBe("/");
    expect(matchLocation(locs, "/").match?.kind).toBe("exact");
    expect(pick("/images/a.png")).toBe("/images/");
    expect(pick("/static/a.PNG")).toBe("\\.(png|jpe?g)$");
    expect(pick("/api/v2/x")).toBe("^/api/v[0-9]+/");
    expect(pick("/api/users")).toBe("/api/");
    expect(pick("/zzz")).toBe("/");
  });
  it("normalizes uris", () => {
    expect(normalizeUri("/a//b/../c?x=1")).toBe("/a/c");
    expect(normalizeUri("/a%20b")).toBe("/a b");
  });
});

describe("rewrite and regex", () => {
  const rules = [
    { regex: "^/old/(.*)$", replacement: "/new/$1", flag: "permanent", line: 1 },
    { regex: "^/blog/(\\d+)/(.*)$", replacement: "/p/$1-$2", flag: "last", line: 2 },
  ];
  it("applies rules", () => {
    expect(applyRewrites(rules, "/old/x", {}).status).toBe(301);
    expect(applyRewrites(rules, "/old/x", {}).result).toBe("/new/x");
    expect(applyRewrites(rules, "/blog/5/z", {}).result).toBe("/p/5-z");
    expect(applyRewrites(rules, "/none", {}).result).toBe("/none");
  });
  it("detects cycles", () => {
    expect(applyRewrites([{ regex: "^/a$", replacement: "/a", flag: "last", line: 1 }], "/a", {}).status).toBe(500);
  });
  it("compiles PCRE named groups", () => {
    expect(compileNginxRegex("^/(?P<id>\\d+)$", false).exec("/42")?.groups?.id).toBe("42");
    expect(() => compileNginxRegex("(", false)).toThrow();
  });
});

describe("htpasswd vectors", () => {
  it("apr1 matches openssl", () => {
    expect(apr1("password", "8sFt66rZ")).toBe("$apr1$8sFt66rZ$CwW5jnBTcCMb9M9VZMRdm/");
  });
  it("sha1", () => {
    expect(shaHash("password")).toBe("{SHA}W6ph5Mm5Pz8GgiULbPgzG37mj9g=");
  });
});
