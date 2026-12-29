import { expect, it } from "vitest";
import { khLines } from "../core/kh-lines";
import { khMore } from "../core/kh-more";

it("translates sentences, keeping markers, names and numbers", () => {
  expect(khMore("- [ ] Docs updated")).toBe("- [ ] បានធ្វើបច្ចុប្បន្នភាពឯកសារ");
  expect(khMore("Only in list 1 (2): feature/a")).toBe("មានតែក្នុង list 1 (2)៖ feature/a");
  expect(khMore("# 1. Read-only checks:")).toBe("# 1. ការពិនិត្យសម្រាប់តែអាន៖");
});

it("leaves commands, git output and config lines unchanged", () => {
  const raw = "git push origin main\nOn branch main\nHostName github.com\nThumbs.db\nAdd range support to the parser";
  expect(khLines(raw)).toBe(raw);
});
