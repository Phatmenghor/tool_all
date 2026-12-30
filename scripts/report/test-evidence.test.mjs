/* node --test scripts/report/test-evidence.test.mjs */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { buildEvidence, judge, writeEvidence } from "./export-test-evidence.mjs";
import { consume, parseQueue, verdict } from "./run-tool-tests.mjs";

const made = [];
after(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

const S = "learning-mode/frontend/src/";
function repo(extra = {}) {
  const root = mkdtempSync(path.join(tmpdir(), "evidence-")) + "/";
  made.push(root);
  const files = {
    "docs/report/inventory.jsonl": ["add-one", "add-two", "seen-only", "never-run"].map((slug) => JSON.stringify({ slug })).join("\n"),
    "docs/parallel/reports/a-tools.csv": "slug,category,verdict,oracle,note\nadd-one,x,PASS,hand sum,math.test.ts\nadd-two,x,FAIL,hand sum,\nseen-only,x,PASS,output,real headless Chrome run\n",
    [S + "tools/client/slugs.ts"]: 'export const C = { "math-tools": ["add-one", "add-two", "seen-only", "never-run"] };',
    [S + "tools/client/index.ts"]: '"math-tools": () => import("./math")',
    [S + "tools/client/math/one.ts"]: 'export const e = { "add-one": 1 };',
    [S + "tools/client/math/two.ts"]: 'export const e = { "add-two": 2 };',
    [S + "tools/client/math/kh.ts"]: "export const kh = 1;",
    [S + "tools/client/math/math.test.ts"]: 'it("x", () => expect(f("add-one")).toBe(1));',
    [S + "workspace/panel.tsx"]: "export const P = 1;",
    ...extra,
  };
  for (const [f, text] of Object.entries(files)) put(root, f, text);
  return root;
}
function put(root, f, text) {
  mkdirSync(path.dirname(root + f), { recursive: true });
  writeFileSync(root + f, text);
}
const bySlug = (e) => Object.fromEntries(e.tools.map((t) => [t.slug, t]));
const report = (file, status, ...assertions) => ({ testResults: [{ name: file, status, assertionResults: assertions.map(([fullName, s]) => ({ fullName, status: s })) }] });

test("maps verdicts honestly and never counts browser runs as a pass", () => {
  const t = bySlug(buildEvidence(repo()));
  assert.equal(t["add-one"].status, "PASSED");
  assert.equal(t["add-two"].status, "FAILED");
  assert.equal(t["seen-only"].status, "NOT_TESTED");
  assert.equal(t["never-run"].status, "NOT_TESTED");
  assert.equal(t["never-run"].testedAt, null);
  const row = (verdict, oracle, note = "") => ({ verdict, oracle, note, file: "f" });
  assert.equal(judge([row("PENDING", "")]).status, "NOT_TESTED");
  assert.equal(judge([row("PASS", "")]).status, "NOT_TESTED");
  assert.equal(judge([row("PARTIAL", "x")]).status, "PARTIAL");
  assert.equal(judge([row("PASS", "x", "browser verification pending")]).status, "PASSED");
  assert.equal(judge([row("PASS", "x", "vitest"), row("PASS", "y", "Real Chrome upload")]).row.oracle, "x");
});

test("the newer report wins", () => {
  const root = repo({ "docs/parallel/reports/b-tools.csv": "slug,category,verdict,oracle,note\nadd-one,x,NOT TESTED,,\n" });
  utimesSync(root + "docs/parallel/reports/a-tools.csv", new Date(1e9), new Date(1e9));
  assert.equal(bySlug(buildEvidence(root))["add-one"].status, "NOT_TESTED");
});

test("fingerprints change only for the sources a tool depends on", () => {
  const root = repo();
  const before = bySlug(buildEvidence(root));
  put(root, "docs/notes.md", "documentation");
  assert.deepEqual(bySlug(buildEvidence(root))["add-one"].fingerprints, before["add-one"].fingerprints);
  put(root, S + "tools/client/math/two.ts", 'export const e = { "add-two": 3 };');
  let now = bySlug(buildEvidence(root));
  assert.deepEqual(now["add-one"].fingerprints, before["add-one"].fingerprints);
  assert.notEqual(now["add-two"].fingerprints.logic, before["add-two"].fingerprints.logic);
  put(root, S + "tools/client/math/kh.ts", "export const kh = 2;");
  put(root, S + "workspace/panel.tsx", "export const P = 2;");
  now = bySlug(buildEvidence(root));
  assert.equal(now["add-one"].fingerprints.logic, before["add-one"].fingerprints.logic);
  assert.notEqual(now["add-one"].fingerprints.khmer, before["add-one"].fingerprints.khmer);
  assert.notEqual(now["add-one"].fingerprints.ui, before["add-one"].fingerprints.ui);
});

test("re-export keeps testedAt for an unchanged result", () => {
  const root = repo();
  const first = bySlug(writeEvidence(root))["add-one"];
  utimesSync(root + "docs/parallel/reports/a-tools.csv", new Date(), new Date(Date.now() + 60000));
  assert.equal(bySlug(buildEvidence(root))["add-one"].testedAt, first.testedAt);
});

test("a pass needs an assertion covering the slug", () => {
  const none = { cited: [] };
  assert.equal(verdict("add-one", none, report("/a.test.ts", "passed", ["adds add-one-more", "passed"])), null);
  assert.equal(verdict("add-one", none, report("/a.test.ts", "passed", ["adds add-one", "passed"])).status, "PASSED");
  assert.equal(verdict("add-one", none, report("/a.test.ts", "failed", ["adds add-one", "failed"])).status, "FAILED");
  assert.equal(verdict("add-one", none, report("/a.test.ts", "passed", ["adds add-one", "skipped"])), null);
  assert.equal(verdict("add-one", { cited: ["/a.test.ts"] }, report("/a.test.ts", "failed", ["other", "failed"])).status, "BLOCKED");
  assert.equal(verdict("add-one", { cited: ["/a.test.ts"] }, report("/a.test.ts", "failed")).status, "BLOCKED");
  assert.deepEqual(parseQueue('{"slug":"a"}\nbroken\n{"slug":"a"}\n{"slug":"../x"}\n'), ["a"]);
});

test("consumes the queue, records the run and keeps uncovered evidence", () => {
  const root = repo({ "docs/report/control/test-queue.jsonl": '{"slug":"add-one"}\n{"slug":"add-two"}\n' });
  let ran;
  const r = consume(root, { now: Date.parse("2030-01-01"), run: (_, files) => {
    ran = files;
    put(root, "docs/report/control/test-queue.jsonl", '{"slug":"never-run"}\n');
    return report(files[0], "passed", ["x", "passed"]);
  } });
  assert.deepEqual(ran.map((f) => path.basename(f)), ["math.test.ts"]);
  assert.deepEqual(r.tested, { "add-one": "PASSED" });
  assert.deepEqual(r.uncovered, ["add-two"]);
  const t = bySlug(JSON.parse(readFileSync(root + "docs/report/control/test-evidence.json", "utf8")));
  assert.equal(t["add-one"].testedAt, "2030-01-01T00:00:00.000Z");
  assert.match(t["add-one"].source, /run-tool-tests: math\.test\.ts/);
  assert.equal(t["add-two"].status, "FAILED");
  assert.ok(existsSync(root + "docs/report/control/test-queue.jsonl"));
  assert.ok(!existsSync(root + "docs/report/control/test-queue.jsonl.processing"));
});
