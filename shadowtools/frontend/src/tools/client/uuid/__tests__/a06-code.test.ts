/* A06: generated Dart is run by the Dart VM with the real `uuid` package, generated Spring/JPA/Hibernate Java is compiled
 * against the real libraries. Both use only what is already in the local pub and Maven caches (skipped when absent). */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { load as parseYaml } from "js-yaml";
import { afterAll, describe, expect, it } from "vitest";
import { withDeterministicEnv } from "../core/env";
import { toEngine } from "../core/spec";
import { codeTools } from "../tools/code";

const gen = async (slug: string, options: Record<string, unknown> = {}) =>
  ((await withDeterministicEnv(async () => toEngine(codeTools[slug])({ text: "", options }))) as { text: string }).text;
const root = mkdtempSync(join(tmpdir(), "a06-code-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

// ---- Dart
const pub = join(homedir(), ".pub-cache/hosted/pub.dev");
const PACKAGES = ["uuid-4.5.1", "crypto-3.0.6", "fixnum-1.1.1", "meta-1.17.0", "sprintf-7.0.0", "collection-1.19.1", "typed_data-1.4.0"];
const dartOk = spawnSync("dart", ["--version"]).status === 0 && PACKAGES.every((p) => existsSync(join(pub, p)));

const dns = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";
function v5(name: string) {
  const h = createHash("sha1")
    .update(Buffer.from(dns.replaceAll("-", ""), "hex"))
    .update(name)
    .digest()
    .subarray(0, 16);
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  return h.toString("hex").replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}

describe.skipIf(!dartOk)("a06 Dart output runs", () => {
  const config = join(root, "package_config.json");
  writeFileSync(
    config,
    JSON.stringify({
      configVersion: 2,
      packages: PACKAGES.map((p) => ({
        name: p.replace(/-[\d.]+$/, ""),
        rootUri: `file://${join(pub, p)}`,
        packageUri: "lib/",
        languageVersion: "3.4",
      })),
    }),
  );
  const run = (name: string, source: string) => {
    const f = join(root, name);
    writeFileSync(f, source);
    const r = spawnSync("dart", ["--enable-asserts", `--packages=${config}`, f], { encoding: "utf8" });
    expect(r.status, `${r.stderr}\n${source}`).toBe(0);
    return r.stdout.trim().split("\n");
  };

  it("[dart-uuid-code-generator] v4, v7, v5, validation, parse and format behave per RFC 9562", async () => {
    for (const style of ["function", "class"]) {
      const code = await gen("dart-uuid-code-generator", { style });
      const p = style === "class" ? "UuidTools." : "";
      const ex = v5("www.example.com");
      const main = `
void main() {
  print(${p}uuidV4());
  print(${p}uuidV4());
  print(DateTime.now().millisecondsSinceEpoch);
  print(${p}uuidV7());
  print(${p}uuidV5('www.example.com'));
  print(${p}uuidIsValid('${ex}'));
  print(${p}uuidIsValid('${ex.slice(1)}'));
  print(${p}uuidParse('${ex}').length);
  print(${p}uuidFormat('${ex}', upper: true, braces: true));
  print(${p}uuidFormat('${ex}', compact: true));
  print(${p}uuidFormat('${ex}', urn: true));
}
`;
      const [a, b, now, v7, name, ok, bad, len, braces, compact, urn] = run(`${style}.dart`, code + main);
      for (const id of [a, b]) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(a).not.toBe(b);
      expect(v7).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(Math.abs(parseInt(v7.replaceAll("-", "").slice(0, 12), 16) - Number(now))).toBeLessThan(2000);
      expect([name, ok, bad, len]).toEqual([ex, "true", "false", "16"]);
      expect([braces, compact, urn]).toEqual([`{${ex.toUpperCase()}}`, ex.replaceAll("-", ""), `urn:uuid:${ex}`]);
    }
    const snippet = await gen("dart-uuid-code-generator", { style: "snippet" });
    run("snippet.dart", /\bmain\s*\(/.test(snippet) ? snippet : `${snippet}\nvoid main() {}\n`);
  }, 180_000);
});

// ---- Java against the real libraries
const m2 = join(homedir(), ".m2/repository");
/** The newest jar of every artifact in the local Maven repository (sources and javadoc excluded). */
function classpath(): string[] {
  const jars: string[] = [];
  const walk = (dir: string) => {
    const entries = readdirSync(dir, { withFileTypes: true });
    const versions = entries.filter((e) => e.isDirectory() && /^\d/.test(e.name)).map((e) => e.name);
    if (versions.length) {
      for (const v of versions.sort((a, b) => b.localeCompare(a, "en", { numeric: true }))) {
        const jar = join(dir, v, `${dir.split("/").pop()}-${v}.jar`);
        if (existsSync(jar)) return void jars.push(jar);
      }
    }
    for (const e of entries) if (e.isDirectory() && !/^\d/.test(e.name)) walk(join(dir, e.name));
  };
  for (const group of ["org/springframework", "jakarta", "org/hibernate"]) if (existsSync(join(m2, group))) walk(join(m2, group));
  return jars;
}
const cp = existsSync(m2) ? classpath() : [];
const javaOk =
  spawnSync("javac", ["-version"]).status === 0 &&
  ["spring-context-", "spring-web-", "spring-data-jpa-", "hibernate-core-", "jakarta.persistence-api-"].every((a) =>
    cp.some((j) => j.split("/").pop()!.startsWith(a)),
  );

const filesOf = (text: string) =>
  text
    .split(/^----- File: /m)
    .slice(1)
    .map((part) => ({ name: part.slice(0, part.indexOf(" ")), body: part.slice(part.indexOf("\n") + 1) }));
let n = 0;
/** Writes the files and compiles every .java one; returns javac's messages ("" on success). Non-Java files are parsed. */
function compile(text: string) {
  const dir = join(root, `j${n++}`);
  const sources: string[] = [];
  for (const f of filesOf(text)) {
    if (f.name.endsWith(".java")) {
      const path = join(dir, f.name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, f.body);
      sources.push(path);
    } else if (f.name.endsWith(".xml")) {
      const d = new DOMParser().parseFromString(f.body.trim(), "application/xml");
      expect(d.getElementsByTagName("parsererror"), f.body).toHaveLength(0);
    } else if (f.name.endsWith(".yml")) expect(parseYaml(f.body)).toHaveProperty("spring.datasource.url");
    else if (f.name.endsWith(".properties")) for (const line of f.body.split("\n")) expect(line).toMatch(/^(#.*|[\w.-]+=.*|)$/);
  }
  expect(sources.length).toBeGreaterThan(0);
  const r = spawnSync("javac", ["-proc:none", "-d", join(dir, "out"), "-cp", cp.join(":"), ...sources], { encoding: "utf8" });
  return r.status === 0 ? "" : r.stderr;
}
const values = (slug: string, name: string) => codeTools[slug].options.find((o) => o.name === name)!.options!.map((o) => o.value);

describe.skipIf(!javaOk)("a06 Java framework output compiles against the real libraries", () => {
  it("[spring-boot-id-generator-code] every kind, with and without the controller", async () => {
    for (const kind of values("spring-boot-id-generator-code", "kind"))
      for (const includeController of [true, false]) {
        const text = await gen("spring-boot-id-generator-code", { kind, includeController, workerId: 3 });
        expect(compile(text), `${kind} ${includeController}\n${text}`).toBe("");
      }
  }, 180_000);

  it("[spring-data-jpa-uuid-configuration-generator] every strategy, database and config format", async () => {
    const slug = "spring-data-jpa-uuid-configuration-generator";
    for (const idStrategy of values(slug, "idStrategy")) {
      const text = await gen(slug, { idStrategy });
      // Hibernate 7 annotations cannot be compiled against the cached Hibernate 6.
      if (idStrategy !== "hibernate-v7") expect(compile(text), `${idStrategy}\n${text}`).toBe("");
    }
    for (const database of values(slug, "database"))
      for (const configFormat of values(slug, "configFormat")) expect(compile(await gen(slug, { database, configFormat }))).toBe("");
  }, 300_000);

  it("[hibernate-uuid-configuration-generator] every style, mapping and JDBC type", async () => {
    const slug = "hibernate-uuid-configuration-generator";
    for (const style of values(slug, "style"))
      for (const mapping of values(slug, "mapping")) {
        const text = await gen(slug, { style, mapping });
        // VERSION_4 and VERSION_7 exist only in Hibernate 7, which is not cached: the output must say so.
        if (mapping === "annotations" && /version-/.test(String(style))) expect(text).toMatch(/VERSION_4 need Hibernate 7/);
        else expect(compile(text), `${style} ${mapping}\n${text}`).toBe("");
      }
    for (const jdbcType of values(slug, "jdbcType")) expect(compile(await gen(slug, { jdbcType }))).toBe("");
  }, 300_000);
});

it("[database-primary-key-comparison] sizes follow from the type widths", async () => {
  const { databaseTools } = await import("../tools/database");
  const r = (await toEngine(databaseTools["database-primary-key-comparison"])({ text: "", options: { rows: 1024 * 1024 } })) as unknown as {
    results: { strategy: string; storageBytes: number; keyColumnAtRows: string; textLength: string; capacity: string }[];
  };
  const by = Object.fromEntries(r.results.map((x) => [x.strategy, x]));
  // int32, int64, 128-bit and 63-bit identifiers
  for (const [name, bytes] of [
    ["int identity", 4],
    ["bigint identity", 8],
    ["UUIDv4", 16],
    ["UUIDv7", 16],
    ["ULID", 16],
    ["Snowflake", 8],
  ] as const)
    expect([by[name].storageBytes, by[name].keyColumnAtRows]).toEqual([bytes, `${bytes} MiB`]);
  expect([by.UUIDv4.textLength, by.UUIDv7.textLength, by.ULID.textLength]).toEqual(["36", "36", "26"]);
  expect(by["int identity"].textLength).toBe(`up to ${String(2 ** 31 - 1).length} digits`);
  expect(by["bigint identity"].textLength).toBe(`up to ${String(2n ** 63n - 1n).length} digits`);
  expect(by["int identity"].capacity).toContain("2.1 billion");
});
