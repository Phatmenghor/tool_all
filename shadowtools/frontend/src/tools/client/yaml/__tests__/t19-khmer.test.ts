// @vitest-environment jsdom
/* Khmer pages explain the fixed rule ids of the YAML security tools; English output stays byte-identical. */
import { afterEach, describe, expect, it } from "vitest";
import { YAML_TOOLS } from "../index";

const KHMER = /[ក-៿]/;
afterEach(() => document.documentElement.removeAttribute("lang"));
const run = async (slug: string, source: string) => (await YAML_TOOLS[slug].run({ options: { source }, text: source } as never)) as any;
const SOURCE = "password: hunter22\nimage: app:latest\nprivileged: true\nx: !!python/object foo\nb: *nope\n";

describe("YAML security tools in Khmer", () => {
  it("rule findings get a Khmer message, ids and offsets stay", async () => {
    document.documentElement.lang = "km";
    const r = await run("yaml-security-analyzer", SOURCE.replace("b: *nope\n", ""));
    const findings = r.documents[0].findings;
    expect(findings.map((f: any) => f.rule)).toEqual(expect.arrayContaining(["secret-key", "unpinned-image", "privileged-or-debug"]));
    for (const f of findings) {
      expect(f.message).toMatch(KHMER);
      expect(f.message).not.toMatch(/[A-Za-z]{4,} [A-Za-z]{3,}/);
    }
    expect(r.documents[0].tags[0].message).toMatch(KHMER);
    expect(r.documents[0].tags[0].ecosystem).toBe("PyYAML");
  });
  it("other security tools: scanner, unsafe tags, configuration checker", async () => {
    document.documentElement.lang = "km";
    expect((await run("yaml-secret-scanner", SOURCE.replace("b: *nope\n", "")))).toBeTruthy();
    for (const slug of ["yaml-secret-scanner", "yaml-sensitive-data-detector", "yaml-configuration-security-checker"]) {
      const r = await run(slug, SOURCE.replace("b: *nope\n", ""));
      for (const f of r.documents[0]) expect(f.message).toMatch(KHMER);
    }
    const t = await run("yaml-unsafe-tag-detector", "x: !!python/object foo\n");
    expect(t.documents[0][0].message).toMatch(KHMER);
  });
  it("alias issues are explained in Khmer", async () => {
    document.documentElement.lang = "km";
    const r = await run("yaml-alias-expansion-analyzer", "a: &x 1\nb: *x\n");
    expect(r.documents[0].issues).toEqual([]);
    const bad = await run("yaml-alias-expansion-analyzer", "b: *nope\n").catch((e: Error) => e);
    expect(bad instanceof Error ? bad.message : JSON.stringify(bad)).toMatch(KHMER);
  });
  it("English output has no message field", async () => {
    document.documentElement.lang = "en";
    const r = await run("yaml-security-analyzer", "password: hunter22\nimage: app:latest\n");
    expect(JSON.stringify(r)).not.toContain('"message"');
    expect(r.documents[0].findings).toEqual([
      { rule: "secret-key", offset: 10 },
      { rule: "unpinned-image", offset: 19 },
    ]);
  });
});

it("localizes schema diagnostics while preserving paths and keywords", async () => {
  const source = "name: Tea";
  const options = { source, schema: '{"properties":{"name":{"type":"integer"}}}' };
  const validate = () => YAML_TOOLS["yaml-schema-validator"].run({ text: source, options } as never);
  expect(await validate()).toMatchObject({ documents: [{ errors: [{ message: "must be integer" }] }] });
  document.documentElement.lang = "km";
  expect(await validate()).toMatchObject({
    documents: [{ errors: [{ path: "/name", keyword: "type", message: "តម្លៃត្រូវតែមានប្រភេទ integer។" }] }],
  });
});
