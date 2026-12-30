import { expect, it } from "vitest";
import { khDeep } from "../core/kh-lines";

it("translates Docker findings while preserving raw log lines", () => {
  const log = "ERROR failed to connect to db: connection refused";
  expect(khDeep({ log, finding: "Seccomp filtering is switched off." })).toEqual({
    log,
    finding: "ការត្រងដោយ Seccomp ត្រូវបានបិទ។",
  });
});
