import { load } from "js-yaml";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "yaml-tools";
const yaml = (slug: string, source: string, options: Record<string, unknown> = {}) => run(category, slug, { source, ...options });

const settings = "name: example\npassword: placeholder\ntls: false\nrunAsUser: 0\nimage: sample:latest\n";
const securityRules = [
  { rule: "disabled-protection", offset: settings.indexOf("tls:") },
  { rule: "root-user", offset: settings.indexOf("runAsUser:") },
  { rule: "unpinned-image", offset: settings.indexOf("image:") },
];
const passwordFinding = { rule: "secret-key", offset: settings.indexOf("placeholder") };

kat(category, "yaml-security-analyzer", "Hand-labeled dummy credential and configuration findings", async () => {
  expect(await yaml("yaml-security-analyzer", settings)).toMatchObject({
    documents: [{ document: 1, aliases: { aliases: 0, anchors: 0, issues: [] }, tags: [], findings: [passwordFinding, ...securityRules] }],
  });
});

kat(category, "yaml-sensitive-data-detector", "Hand-labeled password value and source offset", async () => {
  expect(await yaml("yaml-sensitive-data-detector", settings)).toEqual({ documents: [[passwordFinding]] });
});

kat(category, "yaml-secret-scanner", "Hand-labeled dummy credential and test connection URI", async () => {
  const uri = "postgresql://sample:placeholder@example.invalid/db";
  const source = settings + "address: " + uri + "\n";
  expect(await yaml("yaml-secret-scanner", source)).toEqual({
    documents: [[passwordFinding, { rule: "secret-pattern", offset: source.indexOf(uri) }]],
  });
});

kat(category, "yaml-unsafe-tag-detector", "Hand-classified inert custom and YAML core tags", async () => {
  const source = "first: !!str 4\nsecond: !fixture sample\n";
  expect(await yaml("yaml-unsafe-tag-detector", source)).toEqual({
    documents: [[{ tag: "!fixture", ecosystem: "custom", offset: source.indexOf("sample") }]],
  });
});

kat(category, "yaml-alias-expansion-analyzer", "Hand-counted alias expansion of a two-element sequence", async () => {
  const source = "first: &a [xy, 7]\nsecond: *a";
  expect(await yaml("yaml-alias-expansion-analyzer", source)).toEqual({
    documents: [{ aliases: 1, anchors: 1, expandedNodes: 9, expandedCharacters: 15, expandedDepth: 3, issues: [] }],
  });
});

kat(category, "yaml-sensitive-data-masking", "js-yaml decoding against hand-redacted anchor and alias values", async () => {
  const output = await yaml("yaml-sensitive-data-masking", "password: &a placeholder\nbackup: *a\nname: example\n", {
    replacement: "MASKED",
  });
  expect(load(output)).toEqual({ password: "MASKED", backup: "MASKED", name: "example" });
});

kat(category, "yaml-sanitizer", "js-yaml decoding of a hand-sanitized document", async () => {
  const output = await yaml("yaml-sanitizer", "# remove this\nname: !fixture example\npassword: placeholder\ncount: !!int 3\n");
  expect(load(output)).toEqual({ name: "example", password: "[REDACTED]", count: 3 });
  expect(output).not.toMatch(/!fixture|remove this|placeholder/);
});

kat(category, "yaml-configuration-security-checker", "Hand-labeled insecure settings and safe controls", async () => {
  const source = settings + "more:\n  tls: true\n  runAsUser: 1000\n  image: sample:1.2.3\n";
  expect(await yaml("yaml-configuration-security-checker", source)).toEqual({ documents: [securityRules] });
});
