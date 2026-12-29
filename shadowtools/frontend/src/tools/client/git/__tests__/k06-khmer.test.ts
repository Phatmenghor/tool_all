import { describe, expect, it } from "vitest";
import { khMore } from "../core/kh-more";

describe("K06 git Khmer lines", () => {
  it("translates prose and keeps commands and columns", () => {
    expect(khMore("- [ ] Host key fingerprint checked against the official page on first connect")).toMatch(/^- \[ \] .*fingerprint/);
    expect(khMore("# 6. Use SSH remotes")).toBe("# 6. ប្រើ remote តាម SSH");
    expect(khMore("Only in A: -")).toBe("មានតែក្នុង A៖ -");
    expect(khMore("MISSING  needs 2.38    git rebase --update-refs   (instead: rebase each stacked branch by hand)")).toBe(
      "MISSING  ត្រូវការ 2.38    git rebase --update-refs   (ជំនួស៖ rebase សាខាត្រួតគ្នានីមួយៗដោយដៃ)",
    );
    expect(khMore("OK       needs 2.23    git switch and git restore")).toBe("OK       ត្រូវការ 2.23    git switch and git restore");
  });
});
