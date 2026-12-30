import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scanDesign, designStatus } from "../design.mjs";

const root = mkdtempSync(join(tmpdir(), "ai-design-"));
const put = (p, c = "x") => { mkdirSync(join(root, p, ".."), { recursive: true }); writeFileSync(join(root, p), c); };
put("learning-mode/frontend/src/app/(auth)/login/page.tsx");
put("learning-mode/frontend/src/app/(site)/(home)/page.tsx");
put("learning-mode/frontend/src/app/(dashboard)/admin/users/page.tsx");
put("learning-mode/frontend/src/app/forbidden/page.tsx");
put("learning-mode/frontend/src/tools/client-manifest.json", JSON.stringify(["a", "b", "c"]));
put("learning-mode/frontend/src/workspace/layouts/form-result.tsx");

test("scan counts a fixture tree and never invents verification", () => {
  const r = scanDesign({ root });
  assert.equal(r.counts.registeredRoutes, 4);
  assert.equal(r.counts.registeredTools, 3);
  assert.equal(r.counts.uniqueTemplates, 1);
  assert.equal(r.counts.individuallyDesignedScreens, 0);
  assert.equal(r.counts.functionallyVerifiedTools, null);
  assert.equal(r.counts.functionallyVerifiedToolsSource, "unknown");
  assert.equal(r.counts.visuallyReviewedTools, null);
  assert.equal(r.groups.length, 9);
  assert.match(r.note, /NOT visual verification/);
  assert.ok(r.groups.find((g) => g.id === "04").screens.some((s) => s.route === "/login"));
});

test("status reports not configured and no verified capabilities", () => {
  const s = designStatus({ root });
  for (const k of ["stitch", "figma"]) {
    assert.equal(s.integrations[k].state, "not configured");
    assert.equal(s.integrations[k].configured, false);
    assert.deepEqual(s.integrations[k].verifiedCapabilities, []);
    assert.equal(s.integrations[k].readWrite, "unverified");
  }
});
