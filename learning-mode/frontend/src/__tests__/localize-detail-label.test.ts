import { describe, expect, it } from "vitest";
import type { ToolDetail } from "@/features/categories";
import { localizeToolDetail } from "@/workspace/lib/localize-detail";

const detail = (label: string) => ({ definition: { options: [{ name: "input", label, type: "textarea" }] } }) as unknown as ToolDetail;
const labelOf = (label: string) => localizeToolDetail((key) => key, detail(label)).definition.options[0].label;

describe("localizeToolDetail field labels", () => {
  it("replaces a sample document used as a label", () => {
    expect(labelOf('{ "user": "sok", "password": "Secret123" }')).toBe("Input");
    expect(labelOf("JSON array of objects")).toBe("JSON array of objects");
    expect(labelOf("[REDACTED]")).toBe("[REDACTED]");
  });
});
