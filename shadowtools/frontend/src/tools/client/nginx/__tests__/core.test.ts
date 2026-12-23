/* Parser, formatter, validator and builder behaviour with golden outputs. */
import { describe, expect, it } from "vitest";
import { Gen, listenBlock, proxyBody, tlsBlock, upstreamBlock } from "../builders";
import { DIRECTIVES, directiveFor, lookupDirective } from "../directives";
import { formatConfig, printNodesToString } from "../printer/formatter";
import { parse, walk } from "../parser";
import { validate } from "../validator";
import { DEFAULT_TARGET } from "../target";

const SAMPLE = `user nginx;
worker_processes auto;
events{worker_connections 1024;}
http {
include mime.types; # types

    map $http_upgrade $connection_upgrade { default upgrade; '' close; }
  upstream app { server 127.0.0.1:3000 weight=2; keepalive 16; }


  server {
        listen 80;
    server_name example.com www.example.com;
    # static
    location ~* \\.(js|css)$ { expires 30d; add_header Cache-Control "public, immutable"; }
    location / { proxy_pass http://app; proxy_set_header Host $host; }
    location /api/ { if ($request_method = POST) { return 405; } return 200 "${"${host}"}"; }
  }
}
`;

describe("parser", () => {
  it("parses blocks, args, quotes and comments", () => {
    const r = parse(SAMPLE);
    expect(r.issues).toEqual([]);
    const names: string[] = [];
    walk(r.nodes, (d) => names.push(d.name));
    expect(names).toContain("upstream");
    expect(names.filter((n) => n === "location")).toHaveLength(3);
    const events = r.nodes.find((n) => n.type === "directive" && n.name === "events");
    expect(events && events.type === "directive" && events.block).toHaveLength(1);
  });

  it("reports missing semicolon, unclosed block and stray brace", () => {
    expect(parse("a b\n}").issues.map((i) => i.code)).toEqual(["NGX001", "NGX002"]);
    expect(parse("server {\n listen 80;\n").issues.map((i) => i.code)).toEqual(["NGX003"]);
    expect(parse('add_header X "abc;').issues.map((i) => i.code)).toContain("NGX004");
  });

  it("keeps ${var} braces inside a word", () => {
    const r = parse("set $x ${host}_y;");
    expect(r.issues).toEqual([]);
    expect(r.nodes[0].type === "directive" && r.nodes[0].args[1].value).toBe("${host}_y");
  });
});

describe("formatter", () => {
  it("prints the canonical layout (golden)", () => {
    expect(formatConfig(SAMPLE, { indent: 2 }).text).toBe(`user nginx;
worker_processes auto;
events {
  worker_connections 1024;
}
http {
  include mime.types; # types

  map $http_upgrade $connection_upgrade {
    default upgrade;
    '' close;
  }
  upstream app {
    server 127.0.0.1:3000 weight=2;
    keepalive 16;
  }

  server {
    listen 80;
    server_name example.com www.example.com;
    # static
    location ~* \\.(js|css)$ {
      expires 30d;
      add_header Cache-Control "public, immutable";
    }
    location / {
      proxy_pass http://app;
      proxy_set_header Host $host;
    }
    location /api/ {
      if ($request_method = POST) {
        return 405;
      }
      return 200 "\${host}";
    }
  }
}
`);
  });

  it("is idempotent and round-trips the AST", () => {
    const once = formatConfig(SAMPLE).text;
    expect(formatConfig(once).text).toBe(once);
    const strip = (src: string) => {
      const out: string[] = [];
      walk(parse(src).nodes, (d, p) => out.push(`${p.length}:${d.name}:${d.args.map((a) => a.raw).join(" ")}`));
      return out;
    };
    expect(strip(once)).toEqual(strip(SAMPLE));
  });

  it("minifies to one line per config", () => {
    const min = printNodesToString(parse("server {\n listen 80; # x\n location / { return 200; }\n}").nodes, {
      minify: true,
      keepComments: false,
    });
    expect(min).toBe("server{listen 80; location /{return 200;}}\n");
    expect(parse(min).issues).toEqual([]);
  });

  it("leaves broken structure untouched", () => {
    const bad = "server {\n listen 80;";
    expect(formatConfig(bad).text).toBe(bad);
  });
});

describe("directive database", () => {
  it("has unique name+context pairs and parseable rows", () => {
    const seen = new Set<string>();
    for (const d of DIRECTIVES) {
      for (const c of d.contexts) {
        const k = `${d.name}@${c}`;
        expect(seen.has(k), k).toBe(false);
        seen.add(k);
      }
      expect(d.description.length).toBeGreaterThan(3);
    }
    expect(DIRECTIVES.length).toBeGreaterThan(300);
    expect(lookupDirective("proxy_pass").length).toBe(2);
    expect(directiveFor("proxy_pass", "l")?.args).toEqual({ min: 1, max: 1, types: [] });
  });
});

describe("validator", () => {
  const codes = (src: string, t = DEFAULT_TARGET) => validate(src, { target: t }).issues.map((i) => i.code);

  it("accepts a good config", () => {
    const r = validate(SAMPLE);
    expect(r.issues.filter((i) => i.severity === "error")).toEqual([]);
  });

  it("flags wrong context, unknown directive, arguments and duplicates", () => {
    expect(codes("events { worker_connections 10; }\nhttp { proxy_pass http://x; }")).toContain("NGX102");
    expect(codes("http { frobnicate on; }")).toContain("NGX101");
    expect(codes("http { server { listen; } }")).toContain("NGX103");
    expect(codes("http { sendfile maybe; }")).toContain("NGX104");
    expect(codes("http { server { root /a; root /b; } }")).toContain("NGX105");
    expect(codes("http { server { location / { if $x { return 1; } } } }")).toContain("NGX111");
  });

  it("checks version, module, edition and deprecations", () => {
    const old = { ...DEFAULT_TARGET, nginxVersion: "1.18" };
    expect(codes("http { server { listen 443 ssl; http2 on; } }", old)).toContain("NGX106");
    expect(codes("http { server { listen 443 ssl http2; ssl_certificate a; ssl_certificate_key b; } }", DEFAULT_TARGET)).toContain(
      "NGX107",
    );
    expect(codes("http { brotli on; }")).toContain("NGX108");
    expect(codes("http { brotli on; }", { ...DEFAULT_TARGET, modules: ["brotli"] })).not.toContain("NGX108");
    expect(codes("upstream a { sticky cookie srv; server 1.1.1.1; }")).toContain("NGX109");
    expect(codes("http { server { ssl on; } }")).toContain("NGX107");
  });

  it("flags unknown zones, regex proxy_pass URI, TLS without certificate, default_server twice", () => {
    expect(codes("http { server { location / { limit_req zone=nope; } } }")).toContain("NGX201");
    expect(codes("http { server { location ~ ^/a { proxy_pass http://h.example.com/x; } } }")).toContain("NGX202");
    expect(codes("http { server { listen 443 ssl; } }")).toContain("NGX205");
    expect(codes("http { server { listen 80 default_server; } server { listen 80 default_server; } }")).toContain("NGX204");
  });

  it("treats a lone server block as a fragment", () => {
    const r = validate("server { listen 80; location / { return 200; } }");
    expect(r.context).toBe("h");
    expect(r.errors).toBe(0);
  });

  it("gives position, explanation and fix for every issue", () => {
    const r = validate("http {\n  sendfile maybe;\n}");
    const i = r.issues[0];
    expect([i.line, i.col]).toEqual([2, 12]);
    expect(i.explanation.length + i.fix.length).toBeGreaterThan(10);
  });
});

describe("builders", () => {
  it("emits http2 syntax by version and explains HTTP/3 omission", () => {
    const build = (v: string) => {
      const g = new Gen({ ...DEFAULT_TARGET, nginxVersion: v });
      const s = g.block("s");
      listenBlock(s, { ssl: true, http2: true, http3: true, ipv6: true, reuseport: true });
      return { text: g.render(s.nodes), notes: g.notes };
    };
    const old = build("1.24");
    expect(old.text).toContain("listen 443 ssl http2;");
    expect(old.text).not.toContain("quic");
    expect(old.notes.map((n) => n.directive)).toContain("http3");
    const modern = build("1.28");
    expect(modern.text).toContain("http2 on;");
    expect(modern.text).toContain("listen 443 quic reuseport;");
    expect(modern.notes).toEqual([]);
  });

  it("drops directives for missing modules with a note", () => {
    const g = new Gen(DEFAULT_TARGET);
    const h = g.block("h");
    h.d("brotli", "on").d("gzip", "on");
    expect(g.render(h.nodes)).toBe("gzip on;\n");
    expect(g.notes[0].reason).toBe("module");
  });

  it("builds a proxy server that validates cleanly for every version", () => {
    for (const v of ["1.18", "1.20", "1.22", "1.24", "1.26", "1.28", "1.29"]) {
      const g = new Gen({ ...DEFAULT_TARGET, nginxVersion: v });
      const h = g.block("h");
      upstreamBlock(h, {
        name: "app",
        servers: [
          { address: "10.0.0.1:3000", weight: 2 },
          { address: "10.0.0.2:3000", backup: true },
        ],
        keepalive: 16,
      });
      h.sub("server", [], "s", (s) => {
        listenBlock(s, { ssl: true, http2: true, http3: true, ipv6: true, reuseport: true });
        s.d("server_name", "example.com");
        tlsBlock(s, { cert: "/etc/ssl/a.pem", key: "/etc/ssl/a.key", ocsp: true, trustedCert: "/etc/ssl/ca.pem", resolver: "1.1.1.1" });
        s.sub("location", ["/"], "l", (l) => proxyBody(l, { pass: "http://app", websocket: true }));
      });
      const text = g.render(h.nodes);
      const r = validate(text, { target: { ...DEFAULT_TARGET, nginxVersion: v } });
      expect(
        r.issues.filter((i) => i.severity === "error"),
        `${v}\n${text}`,
      ).toEqual([]);
    }
  });
});
