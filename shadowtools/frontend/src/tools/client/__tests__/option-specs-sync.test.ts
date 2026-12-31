import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Browser engines read option specs from src/tools/client/specs (a copy of the backend category) so the Next.js build never
// imports files outside the frontend project. This keeps that copy honest.
describe("client option specs", () => {
  it("match the backend category", () => {
    const script = join(__dirname, "..", "..", "..", "..", "scripts", "sync-client-option-specs.mjs");
    expect(() => execFileSync(process.execPath, [script, "--check"], { stdio: "pipe" })).not.toThrow();
  });
});
