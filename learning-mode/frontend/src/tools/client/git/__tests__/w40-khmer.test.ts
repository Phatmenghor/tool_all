import { expect, it } from "vitest";
import { khLines } from "../core/kh-lines";

it("keeps the scope, warning, and backup command intact", () => {
  expect(khLines("# WARNING: these commits are not in the new order and would be LOST:")).toMatch(/^# ការព្រមាន៖ commit/);
  const warning = "# WARNING: Discarding untracked changes is permanent for anything not committed.";
  expect(khLines(warning)).toContain("ឯកសារដែល Git មិនតាមដាន");
  expect(khLines(warning)).not.toContain("-x");
  expect(khLines(warning + " -x also removes ignored files such as .env and local config.")).toContain("-x ក៏លុប");
  const cmd = "git push origin backup/team/a:team/a --force-with-lease";
  expect(khLines("# Recovery: " + cmd + ", or git reset to the backup branch")).toBe(
    "# ការស្ដារ៖ " + cmd + " ឬប្រើ git reset ទៅសាខាបម្រុងទុក",
  );
});

it("preserves report values and surrounding whitespace without modifying shell text", () => {
  expect(khLines("Global opts : -C repo")).toBe("ជម្រើសទូទៅ៖ -C repo");
  expect(khLines("  Total lines deleted: 17  ")).toBe("  ចំនួនបន្ទាត់ដែលបានលុបសរុប៖ 17  ");
  expect(khLines("Commits: 3 of 4 (75.0%)")).toBe("ចំនួន commit៖ 3 ក្នុងចំណោម 4 (75.0%)");
  expect(khLines("echo Total lines added: 7")).toBe("echo Total lines added: 7");
});

it("translates rebase recovery and preserves unknown identifiers", () => {
  expect(khLines("# Recovery: backup branch backup/team/a")).toBe("# ការស្ដារ៖ សាខាបម្រុងទុក backup/team/a");
  expect(khLines("constructor\n# git show: toString")).toBe("constructor\n# git show: toString");
});
