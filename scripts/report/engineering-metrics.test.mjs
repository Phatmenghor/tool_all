import assert from "node:assert/strict";
import test from "node:test";
import { computeMetrics, UNKNOWN } from "./engineering-metrics.mjs";

const now = new Date("2026-12-29T12:00:00").getTime();
const base = () => ({
  now,
  inventory: ["a", "b", "c", "d", "e"].map((slug) => ({ slug, status: "READY" })).concat([{ slug: "f", status: "DRAFT" }]),
  tools: [
    { file: "old-tools.csv", mtime: 1, text: "slug,category,verdict,oracle,note\na,x,NOT TESTED,,\nb,x,PASS,o,\nc,x,FAIL,,\nzzz,x,PASS,o,\n" },
    { file: "new-tools.csv", mtime: 2, text: 'slug,category,verdict,oracle,note\na,x,PASS,"o, with comma",\nd,x,BLOCKED,,"n"\n' },
  ],
  translations: [
    { file: "T01.md", title: "# T01 csv Khmer completion", result: "done" },
    { file: "T02.md", title: "# T02 - Khmer: json", result: "partial" },
    { file: "T03.md", title: "# T03 x", result: "" },
  ],
  bugsCsv: "Bug ID,Feature,Status\nBUG-1,x,FAIL\nBUG-2,y,PASS\nBUG-3,z,IN PROGRESS\n",
  verified: "x\told\t2026-12-29 08:00\t10 passed\nfull\th\t2026-12-29 10:30\t19032 passed 0 failed\n",
  tasks: "id\tstatus\towner\tupdated\ttitle\tnote\nA\tdone\tc\t2026-12-29 11:30\tt\tn\nB\tdone\tc\t2026-12-29 01:00\tt\tn\nC\tpending\t-\t-\tt\tn\nD\tactive\tc\t2026-12-29 11:00\tt\tn\n",
  supervisor: null,
});

test("latest row per slug, newest file wins, unknown slugs ignored", () => {
  const m = computeMetrics(base());
  assert.equal(m.tools.total, 6);
  assert.equal(m.functionalCorrectness.PASS, 2); // a (new file) and b
  assert.equal(m.functionalCorrectness.FAIL, 1);
  assert.equal(m.functionalCorrectness.BLOCKED, 1);
  assert.equal(m.functionalCorrectness["NOT TESTED"], 0);
  assert.equal(m.functionalCorrectness.noRow, 2); // e, f
  assert.equal(m.tools.unknownSlugsInReports, 1);
  assert.equal(m.functionalCorrectness.percentPass, 33.3);
  assert.equal(m.implementation.implemented, 5);
});

test("translation, defects, tests, visual review", () => {
  const m = computeMetrics(base());
  assert.equal(m.translation.done, 1);
  assert.equal(m.translation.partial, 2);
  assert.equal(m.translation.families[2].state, "no RESULT line");
  assert.equal(m.translation.stringLevelCoveragePercent, UNKNOWN);
  assert.equal(m.knownDefects.openBugRows, 2);
  assert.equal(m.automatedTests.passed, 19032);
  assert.equal(m.automatedTests.failed, 0);
  assert.deepEqual(m.ownerVisualReview, { state: "DEFERRED TO OWNER", counted: false });
});

test("rate and ETA from task timestamps, UNKNOWN when unmeasurable", () => {
  const m = computeMetrics(base());
  assert.equal(m.progress.doneLast24h, 2);
  assert.equal(m.progress.eta.hours, 24); // 2 remaining / (2/24 per hour)
  const none = base(); none.tasks = "id\tstatus\n"; none.verified = ""; none.tools = [];
  const u = computeMetrics(none);
  assert.equal(u.progress.eta.hours, UNKNOWN);
  assert.equal(u.automatedTests.passed, UNKNOWN);
  assert.equal(u.functionalCorrectness.PASS, 0);
});

test("supervisor done counts take priority", () => {
  const i = base(); i.supervisor = { done: { lastHour: 5, last24h: 48 } };
  const m = computeMetrics(i);
  assert.equal(m.progress.doneTasksPerHour24h, 2);
  assert.equal(m.progress.eta.hours, 1);
});
