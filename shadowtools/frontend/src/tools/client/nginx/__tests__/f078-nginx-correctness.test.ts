/* F078: nginx generators and local-mode checkers asserted against independent answers: openssl (apr1 hashes, a real X.509
   certificate), apache htpasswd (bcrypt verification), node:crypto (sha1), and JavaScript RegExp semantics for the emitted
   nginx regular expressions. `nginx -t` is not installed here, so config validity is checked structurally only. */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const cat = "nginx-tools" as const;
const gen = async (slug: string, options: Record<string, unknown> = {}) => (await run(cat, slug, options)) as string;
const count = (s: string, needle: string) => s.split(needle).length - 1;

/** Every `{` closes, every directive line ends with `;` or a brace (the shape `nginx -t` checks first). */
function wellFormed(conf: string) {
  let depth = 0;
  for (const raw of conf.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (!/[;{}]$/.test(line)) return `unterminated: ${line}`;
    for (const ch of line.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, "")) {
      if (ch === "{") depth++;
      if (ch === "}") depth--;
      if (depth < 0) return `unbalanced: ${line}`;
    }
  }
  return depth === 0 ? "" : "unclosed block";
}
const block = (conf: string, head: string) => {
  const i = conf.indexOf(head);
  expect(i, `${head} missing`).toBeGreaterThanOrEqual(0);
  const j = conf.indexOf("\n    }", i);
  return conf.slice(i, j);
};
/** nginx `~*`/`~` pattern (PCRE) -> JS RegExp for the subset these tools emit. */
const re = (pattern: string, flags = "") => new RegExp(pattern, flags);

kat(
  cat,
  "nginx-api-endpoint-blocker",
  "listed paths, regex entry and actuator toggle are protected; fall-through location stays open",
  async () => {
    const out = await gen("nginx-api-endpoint-blocker", {
      domain: "api.test",
      paths: "/internal/\n/api/v1/debug\n~ ^/api/.*/export$",
      allowIps: "10.0.0.0/8",
      actuator: true,
      swagger: false,
      admin: false,
      debug: false,
    });
    expect(wellFormed(out)).toBe("");
    for (const head of [
      "location ^~ /internal/ {",
      "location ^~ /api/v1/debug {",
      "location ~ ^/api/.*/export$ {",
      "location ^~ /actuator {",
    ]) {
      const b = block(out, head);
      expect(b).toContain("allow 10.0.0.0/8;");
      expect(b).toContain("deny all;");
    }
    expect(block(out, "location / {")).not.toContain("deny");
    const off = await gen("nginx-api-endpoint-blocker", {
      domain: "api.test",
      paths: "/internal/",
      actuator: false,
      swagger: false,
      admin: false,
      debug: false,
    });
    expect(off).not.toContain("/actuator");
    expect(off).toContain("location ^~ /internal/ {");
  },
);

kat(
  cat,
  "nginx-basic-authentication-generator",
  "apr1 hash equals openssl passwd -apr1, sha1 equals node:crypto, bcrypt verifies with Apache htpasswd",
  async () => {
    const pw = "S3cret-pass-078";
    const apr = await gen("nginx-basic-authentication-generator", {
      domain: "x.test",
      username: "alice",
      password: pw,
      algorithm: "apr1",
      realm: "Staff only",
    });
    expect(
      wellFormed(
        apr
          .split("\n")
          .filter((l) => !/^alice:/.test(l))
          .join("\n"),
      ),
    ).toBe("");
    expect(apr).toContain('auth_basic "Staff only";');
    expect(apr).toContain("auth_basic_user_file /etc/nginx/.htpasswd;");
    const aprLine = apr.split("\n").find((l) => l.startsWith("alice:"))!;
    const [, , salt] = aprLine.slice("alice:".length).split("$");
    expect(execFileSync("openssl", ["passwd", "-apr1", "-salt", salt!, pw], { encoding: "utf8" }).trim()).toBe(
      aprLine.slice("alice:".length),
    );

    const sha = await gen("nginx-basic-authentication-generator", { domain: "x.test", username: "bob", password: pw, algorithm: "sha1" });
    expect(sha.split("\n")).toContain("bob:{SHA}" + createHash("sha1").update(pw).digest("base64"));

    const bc = await gen("nginx-basic-authentication-generator", {
      domain: "x.test",
      username: "carol",
      password: pw,
      algorithm: "bcrypt",
      cost: 5,
    });
    const bcLine = bc.split("\n").find((l) => l.startsWith("carol:"))!;
    expect(bcLine).toMatch(/^carol:\$2[aby]\$05\$[./A-Za-z0-9]{53}$/);
    const dir = mkdtempSync(path.join(tmpdir(), "f078-"));
    try {
      writeFileSync(path.join(dir, "pw"), bcLine + "\n");
      execFileSync("htpasswd", ["-vb", path.join(dir, "pw"), "carol", pw], { stdio: "pipe" });
      expect(() => execFileSync("htpasswd", ["-vb", path.join(dir, "pw"), "carol", pw + "x"], { stdio: "pipe" })).toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);

kat(cat, "nginx-content-security-policy-generator", "typed source lists reach their own directive", async () => {
  const out = await gen("nginx-content-security-policy-generator", {
    preset: "custom",
    domain: "csp.test",
    defaultSrc: "'none'",
    scriptSrc: "'self' https://cdn.test",
    styleSrc: "'self'",
    imgSrc: "'self' data:",
  });
  expect(wellFormed(out)).toBe("");
  const header = /add_header Content-Security-Policy "([^"]*)"/.exec(out)![1]!;
  const dirs = Object.fromEntries(
    header
      .split(";")
      .map((d) => d.trim().split(/\s+/))
      .map(([k, ...v]) => [k, v.join(" ")]),
  );
  expect(dirs["default-src"]).toBe("'none'");
  expect(dirs["script-src"]).toBe("'self' https://cdn.test");
  expect(dirs["style-src"]).toBe("'self'");
  expect(dirs["img-src"]).toBe("'self' data:");
});

kat(
  cat,
  "nginx-cors-config-generator",
  "wildcard origin becomes a regex matching exactly one sub-domain label (regression: was `https://*\\.` )",
  async () => {
    const out = await gen("nginx-cors-config-generator", {
      domain: "api.test",
      origins: "https://app.example.com\nhttps://*.example.org",
      methods: "GET, POST",
      path: "/api/",
    });
    expect(wellFormed(out)).toBe("");
    const exact = /"(https:\/\/app\.example\.com)" \$http_origin;/.exec(out);
    expect(exact).not.toBeNull();
    const m = /"~(\^https:\/\/[^"]*\$)" \$http_origin;/.exec(out);
    expect(m, out).not.toBeNull();
    const rx = re(m![1]!);
    expect(rx.test("https://app.example.org")).toBe(true);
    expect(rx.test("https://a-1.example.org")).toBe(true);
    expect(rx.test("https://evil.com")).toBe(false);
    expect(rx.test("https://example.org")).toBe(false);
    expect(rx.test("https://a.b.example.org")).toBe(false);
    expect(rx.test("https://app.example.org.evil.com")).toBe(false);
    expect(rx.test("http://app.example.org")).toBe(false);
    expect(out).toContain('add_header Access-Control-Allow-Methods "GET, POST" always;');
    expect(out).toContain('default "";');
    await expect(gen("nginx-cors-config-generator", { origins: "*", credentials: true })).rejects.toThrow();
  },
);

kat(
  cat,
  "nginx-hotlink-protection-generator",
  "valid_referers lists none/blocked/server_names plus allowed hosts; invalid referer is 403",
  async () => {
    const out = await gen("nginx-hotlink-protection-generator", {
      domain: "pics.test",
      allowed: "*.search.test\nfriend.test",
      extensions: "jpg|png",
    });
    expect(wellFormed(out)).toBe("");
    const loc = block(out, "location ~*");
    expect(loc).toMatch(/location ~\* \\\.\(\?:jpg\|png\)\$ \{/);
    expect(loc).toContain("valid_referers none blocked server_names *.search.test friend.test;");
    expect(loc).toMatch(/if \(\$invalid_referer\) \{\s+return 403;/);
    expect(/\.(?:jpg|png)$/i.test("/a/b.PNG")).toBe(true);
  },
);

kat(cat, "nginx-http-method-blocker", "allowed verbs map to 0, everything else 1, Allow header lists the allowed verbs", async () => {
  const out = await gen("nginx-http-method-blocker", {
    domain: "m.test",
    allowed: "GET HEAD",
    style: "map",
    response: "405",
    blockTrace: true,
  });
  expect(wellFormed(out)).toBe("");
  const map = /map \$request_method \$method_blocked \{([^}]*)\}/.exec(out)![1]!;
  const entries = Object.fromEntries([...map.matchAll(/^\s*(\S+) (\d);/gm)].map((x) => [x[1], x[2]]));
  expect(entries).toMatchObject({ default: "1", GET: "0", HEAD: "0", TRACE: "1" });
  expect(entries.POST).not.toBe("0");
  expect(out).toContain('add_header Allow "GET, HEAD" always;');
  expect(out).toMatch(/if \(\$method_blocked\) \{\s+return 405;/);
  const perPath = await gen("nginx-http-method-blocker", {
    domain: "m.test",
    allowed: "GET",
    style: "map",
    response: "405",
    perPath: "/api/ GET POST",
  });
  expect(block(perPath, "location /api/ {")).toContain("limit_except GET POST {");
});

kat(
  cat,
  "nginx-path-traversal-protection-generator",
  "bad-URI regex matches traversal encodings and nothing legitimate; dotfile and backup rules compile",
  async () => {
    const out = await gen("nginx-path-traversal-protection-generator", {
      domain: "t.test",
      root: "/srv/www",
      dotfiles: true,
      extensions: true,
      traversal: true,
      mergeSlashes: true,
      symlinks: true,
    });
    expect(wellFormed(out)).toBe("");
    expect(out).toContain("root /srv/www;");
    const bad = /"~\*(.*)" 1;/.exec(out)![1]!.replace(/\\\\/g, "\\"); // nginx turns \\ into \ inside quotes
    const rx = new RegExp(bad, "i");
    for (const u of ["/a/../etc/passwd", "/a/..%2fetc", "/a/%2e%2e/x", "/a%00.php", "/a/..\\x", "/a/..%5cx"])
      expect(rx.test(u), u).toBe(true);
    for (const u of ["/index.html", "/docs/a.b/c.txt", "/a/b.c/d", "/x\\y"]) expect(rx.test(u), u).toBe(false);
    expect(out).toMatch(/if \(\$bad_uri\) \{\s+return 400;/);
    const dot = /location ~ (\/\\\.\(\?!well-known\)) \{/.exec(out)![1]!;
    expect(new RegExp(dot.replace("/\\.", "/\\.")).test("/.env")).toBe(true);
    expect(new RegExp(dot).test("/.well-known/acme")).toBe(false);
    const ext = /location ~\* (\\\.\(\?:[^ ]*\)\$\|~\$) \{/.exec(out)![1]!;
    const er = new RegExp(ext, "i");
    expect(er.test("/db.sql")).toBe(true);
    expect(er.test("/config.yml~")).toBe(true);
    expect(er.test("/page.html")).toBe(false);
  },
);

kat(cat, "nginx-rate-limit-generator", "each limit gets its own zone with the typed rate and burst, bound to its location", async () => {
  const out = await gen("nginx-rate-limit-generator", {
    domain: "r.test",
    limits: "/ 20r/s 40\n/login 5r/m 5\n/api/ 100r/s 200",
    keyType: "ip",
  });
  expect(wellFormed(out)).toBe("");
  const zones = [...out.matchAll(/limit_req_zone \S+ zone=(\w+):(\w+) rate=(\S+);/g)].map((m) => [m[1], m[3]]);
  expect(zones).toEqual([
    ["rl_20_s", "20r/s"],
    ["rl_5_m", "5r/m"],
    ["rl_100_s", "100r/s"],
  ]);
  expect(block(out, "location /login {")).toContain("limit_req zone=rl_5_m burst=5 nodelay;");
  expect(block(out, "location /api/ {")).toContain("limit_req zone=rl_100_s burst=200 nodelay;");
  expect(block(out, "location / {")).toContain("limit_req zone=rl_20_s burst=40 nodelay;");
  expect(out).toContain("limit_req_status 429;");
  await expect(gen("nginx-rate-limit-generator", { limits: "/login fast 5" })).rejects.toThrow();
});

kat(
  cat,
  "nginx-security-hardening-generator",
  "each security header is emitted once (regression: HSTS was duplicated); paranoid adds preload",
  async () => {
    for (const level of ["basic", "strict", "paranoid"]) {
      const out = await gen("nginx-security-hardening-generator", { domain: "h.test", level, tls: true });
      expect(wellFormed(out), level).toBe("");
      expect(count(out, "add_header Strict-Transport-Security"), level).toBe(1);
      for (const h of ["X-Content-Type-Options", "Referrer-Policy", "X-Frame-Options"])
        expect(count(out, `add_header ${h} `), `${level} ${h}`).toBe(1);
      expect(out).toContain("server_tokens off;");
      expect(out, level).toContain(level === "paranoid" ? "ssl_protocols TLSv1.3;" : "ssl_protocols TLSv1.2 TLSv1.3;");
    }
    const para = await gen("nginx-security-hardening-generator", { domain: "h.test", level: "paranoid", tls: true });
    expect(para).toMatch(/Strict-Transport-Security "max-age=63072000; includeSubDomains; preload"/);
    const plain = await gen("nginx-security-hardening-generator", { domain: "h.test", level: "strict", tls: false });
    expect(plain).not.toContain("Strict-Transport-Security");
    expect(plain).not.toContain("ssl_certificate");
  },
);

kat(cat, "nginx-security-headers-generator", "chosen header values are emitted verbatim, once each, with always", async () => {
  const out = await gen("nginx-security-headers-generator", {
    style: "server",
    domain: "sh.test",
    xFrame: "DENY",
    xContentType: true,
    referrer: "no-referrer",
    hsts: true,
    hstsMaxAge: 31536000,
    hstsSubdomains: false,
  });
  expect(wellFormed(out)).toBe("");
  expect(out).toContain('add_header Strict-Transport-Security "max-age=31536000" always;');
  expect(out).toContain("add_header X-Frame-Options DENY always;");
  expect(out).toContain("add_header X-Content-Type-Options nosniff always;");
  expect(out).toContain("add_header Referrer-Policy no-referrer always;");
  expect(count(out, "add_header X-Frame-Options")).toBe(1);
});

kat(
  cat,
  "nginx-ssl-tls-config-generator",
  "Mozilla profile protocols per profile; HSTS once; cert paths and redirect present",
  async () => {
    const inter = await gen("nginx-ssl-tls-config-generator", {
      domain: "s.test",
      profile: "intermediate",
      certPath: "/c/full.pem",
      keyPath: "/c/key.pem",
    });
    expect(wellFormed(inter)).toBe("");
    expect(inter).toContain("ssl_certificate /c/full.pem;");
    expect(inter).toContain("ssl_certificate_key /c/key.pem;");
    expect(inter).toContain("ssl_protocols TLSv1.2 TLSv1.3;");
    expect(inter).toContain("return 301 https://$host$request_uri;");
    expect(count(inter, "Strict-Transport-Security")).toBe(1);
    const ciphers = /ssl_ciphers ([^;]+);/.exec(inter)![1]!.split(":");
    expect(ciphers).toContain("ECDHE-RSA-AES128-GCM-SHA256");
    expect(ciphers.every((c) => !/RC4|3DES|MD5|NULL|EXPORT|CBC/.test(c))).toBe(true);
    const modern = await gen("nginx-ssl-tls-config-generator", { domain: "s.test", profile: "modern" });
    expect(modern).toContain("ssl_protocols TLSv1.3;");
    expect(modern).not.toContain("TLSv1.2");
  },
);

/* --- checkers: a real certificate made by openssl is the oracle --- */
kat(
  cat,
  "nginx-ssl-certificate-checker",
  "openssl-generated certificate: expiry date, key, self-signed, leaf CA flag match openssl output",
  async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "f078c-"));
    try {
      execFileSync(
        "openssl",
        [
          "req",
          "-x509",
          "-newkey",
          "rsa:2048",
          "-nodes",
          "-keyout",
          path.join(dir, "k.pem"),
          "-out",
          path.join(dir, "c.pem"),
          "-days",
          "100",
          "-subj",
          "/CN=f078.example.test/O=F078",
          "-addext",
          "subjectAltName=DNS:f078.example.test",
          "-addext",
          "basicConstraints=critical,CA:FALSE",
        ],
        { stdio: "pipe" },
      );
      const pem = execFileSync("cat", [path.join(dir, "c.pem")], { encoding: "utf8" });
      const end = execFileSync("openssl", ["x509", "-in", path.join(dir, "c.pem"), "-noout", "-enddate"], { encoding: "utf8" })
        .trim()
        .replace("notAfter=", "");
      const expected = new Date(end);
      const days = Math.floor((expected.getTime() - Date.now()) / 86400000);
      for (const slug of ["nginx-ssl-certificate-checker", "nginx-ssl-certificate-expiry-checker"]) {
        const r: any = await run(cat, slug, { mode: "local", input: pem });
        const ids = r.findings.map((f: { id: string }) => f.id);
        if (slug === "nginx-ssl-certificate-checker") expect(ids, slug).toContain("CERT_SELF_SIGNED");
        else expect(ids, slug).toContain("CERT_EXPIRY_OK");
        expect(ids, slug).not.toContain("CERT_LEAF_IS_CA");
        expect(ids, slug).not.toContain("CERT_EXPIRED");
        expect(
          ids.some((i: string) => /^CERT_EXPIRES_/.test(i)),
          slug,
        ).toBe(false);
        const row = r.tables[0].rows[0];
        const [untilCol, daysCol] = slug === "nginx-ssl-certificate-checker" ? [4, 5] : [1, 2];
        expect(row[untilCol], slug).toBe(expected.toISOString().slice(0, 10));
        expect(Math.abs(row[daysCol] - days), slug).toBeLessThanOrEqual(1);
      }
      const chk: any = await run(cat, "nginx-ssl-certificate-checker", { mode: "local", input: pem });
      expect(chk.tables[0].rows[0][2]).toBe("CN=f078.example.test, O=F078");
      expect(chk.tables[0].rows[0][6]).toBe("RSA 2048");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);
