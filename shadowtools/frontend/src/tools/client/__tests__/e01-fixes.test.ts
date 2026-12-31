/* Regressions found by the R01 robustness harness (task E01). Expected values come from Node's Buffer or the format specs. */
import { describe, expect, it } from "vitest";
import { loadCategoryEngines } from "@/tools/client";
import type { ClientCategory } from "@/tools/client/slugs";

type Out = { text: string };
async function run(cat: ClientCategory, slug: string, text: string, options: Record<string, unknown> = {}): Promise<Out> {
  const engine = (await loadCategoryEngines(cat))[slug];
  return (await engine({ text, options: { input: text, ...options }, files: [] } as never)) as Out;
}
const controlled = async (p: Promise<unknown>) => {
  const e = await p.then(
    () => null,
    (x: Error) => x,
  );
  expect(e).toBeInstanceOf(Error);
  expect(["TypeError", "RangeError", "ReferenceError"]).not.toContain(e!.name);
};
const big = JSON.stringify({ a: "ខ".repeat(100_000), list: Array.from({ length: 200_000 }, () => 1) });

describe("large input does not overflow the stack", () => {
  it("json-to-base64", async () => {
    const r = await run("json-tools", "json-to-base64", big, { minify: true });
    expect(r.text).toBe(Buffer.from(big, "utf8").toString("base64"));
  });
  it("base64-to-json rejects non UTF-8 bytes with a controlled error", async () => {
    await controlled(run("json-tools", "base64-to-json", Buffer.from([0xff, 0xfe, 0xff]).toString("base64")));
  });
  it("messagepack encodes a 200,000 item array", async () => {
    const r = await run("encoding-tools", "messagepack-encoder-decoder", JSON.stringify(Array.from({ length: 200_000 }, () => 1)), {
      mode: "encode",
      format: "hex",
    });
    // array 32 (0xdd), length 0x00030d40, then 200,000 positive fixints
    expect(r.text.replace(/\s/g, "").toLowerCase()).toBe("dd00030d40" + "01".repeat(200_000));
  });
  it("rfc-2047 encodes a long text and it decodes back", async () => {
    const source = "é".repeat(150_000);
    const r = await run("encoding-tools", "rfc-2047-encoder-decoder", source, { mode: "encode", encoding: "B" });
    const decoded = [...r.text.matchAll(/=\?utf-8\?B\?([^?]*)\?=/g)].map((m) => Buffer.from(m[1], "base64").toString("utf8")).join("");
    expect(decoded).toBe(source);
  });
  it("docker command conversion keeps every argument", async () => {
    const lines = Array.from({ length: 150 }, () => "a ".repeat(1000)).join("\\\n");
    const r = await run("docker-tools", "docker-command-to-bash", `docker run alpine echo \\\n${lines}`, {
      from: "bash",
      multiline: false,
    });
    expect(r.text.trim().split(/\s+/)).toHaveLength(150_004);
  });
});

describe("invalid input gives a controlled error or the default", () => {
  it("unknown SQL dialect falls back to PostgreSQL", async () => {
    const r = await run("json-tools", "json-to-sql-create-table", '[{"id":1}]', { dialect: "__bogus__" });
    expect(r.text).toContain('"id" BIGINT NOT NULL');
  });
  it("blank Authorization header", async () => {
    await controlled(run("encoding-tools", "http-authorization-header-parser", "  \n "));
  });
  it("unknown ulimit preset keeps the typed lines", async () => {
    const r = await run("docker-tools", "docker-container-ulimit-generator", "nofile=10:20", { preset: "__bogus__" });
    expect(r.text).toContain("--ulimit nofile=10:20");
  });
  it("endianness converter enforces its 5,000 word limit on one long token", async () => {
    await controlled(run("encoding-tools", "endianness-converter", "a".repeat(200_000)));
  });
  it("workflow analyzer accepts blank text without crashing", async () => {
    await run("git-tools", "github-actions-workflow-analyzer", "  ").catch((e: Error) => expect(e.name).not.toBe("TypeError"));
  });
  it("CSR decoder and chain validator report malformed bytes as a controlled error", async () => {
    const junk = "A".repeat(4000);
    for (const slug of ["certificate-signing-request-decoder", "certificate-chain-validator"]) {
      const e = await run("crypto-tools", slug, junk, { chain: junk }).then(
        () => null,
        (x: Error) => x,
      );
      expect(e?.name).toBe("ClientToolError");
    }
  });
  it("too many docker run commands are refused", async () => {
    await controlled(run("docker-tools", "docker-run-to-docker-compose", "docker run nginx\n".repeat(201)));
  });
});

describe("long unbroken input finishes quickly", () => {
  const long = "x".repeat(300_000);
  for (const [cat, slug] of [
    ["nginx-tools", "nginx-error-troubleshooter"],
    ["sql-tools", "postgresql-explain-analyzer"],
    ["api-tools", "digest-authentication-request-builder"],
    ["api-tools", "api-token-expiration-checker"],
    ["encoding-tools", "encoding-error-troubleshooter"],
  ] as const) {
    it(
      slug,
      async () => {
        const t = performance.now();
        await run(cat, slug, long).catch(() => undefined);
        expect(performance.now() - t).toBeLessThan(10_000);
      },
      30_000,
    );
  }
  it("docker login rejects nothing for a long letters-only variable name, quickly", async () => {
    const t = performance.now();
    const r = await run("docker-tools", "docker-login-command-generator", "", {
      username: "u",
      source: "env",
      secretName: "x".repeat(5000),
    });
    expect(r.text).toContain("--password-stdin");
    expect(performance.now() - t).toBeLessThan(10_000);
  }, 30_000);
});
