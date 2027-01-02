import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { shouldShowRunHint, RunBar } from "../panels/run-bar";
import { workspaceFrameSize } from "../shell/workspace-shell";
import { isTitleClipped } from "@/components/site/tool-title";
import { keepUnitOnlyWhenAsked, localizeCategoryText } from "@/i18n/category-text";
import { translator } from "@/i18n";
import { KeyValueReport } from "@/components/tools/key-value-report";

describe("required-field prompt", () => {
  it("is hidden on an untouched form and shown after typing, changes or a Run attempt", () => {
    expect(shouldShowRunHint({ attempted: false, hasInput: false, changedCount: 0 })).toBe(false);
    expect(shouldShowRunHint({ attempted: true, hasInput: false, changedCount: 0 })).toBe(true);
    expect(shouldShowRunHint({ attempted: false, hasInput: true, changedCount: 0 })).toBe(true);
    expect(shouldShowRunHint({ attempted: false, hasInput: false, changedCount: 2 })).toBe(true);
  });
  it("RunBar keeps the reason for screen readers but reveals it only after a Run attempt", () => {
    const props = {
      shape: { live: false, regenerate: false, inputs: [] },
      session: { text: "", files: [], inputText: () => "", resetAll: vi.fn(), changedCount: 0 },
      runner: { running: false, reason: "Enter text first.", run: vi.fn(), cancel: vi.fn(), tooLong: false },
    } as never;
    render(<RunBar {...(props as object as Parameters<typeof RunBar>[0])} />);
    const hint = screen.getByTestId("submit-hint");
    expect(hint).toHaveTextContent("Enter text first.");
    expect(hint).toHaveClass("sr-only");
    fireEvent.click(screen.getByTestId("workspace-run"));
    expect(hint).not.toHaveClass("sr-only");
  });
});

describe("phone layout helpers", () => {
  it("shortens the compact frame on a phone so the Run bar stays in the first screen", () => {
    expect(workspaceFrameSize(true)).toContain("max-md:h-[min(30rem,calc(100dvh-17rem))]");
    expect(workspaceFrameSize(false)).not.toContain("max-md");
    // stacked panes (desktop only) get more than one screen between them
    expect(workspaceFrameSize(true, true)).toContain("150dvh");
  });
  it("detects a title cut after two lines as well as one cut sideways", () => {
    expect(isTitleClipped({ scrollWidth: 100, scrollHeight: 40, clientHeight: 40 }, { clientWidth: 100 })).toBe(false);
    expect(isTitleClipped({ scrollWidth: 120, scrollHeight: 20, clientHeight: 20 }, { clientWidth: 100 })).toBe(true);
    expect(isTitleClipped({ scrollWidth: 100, scrollHeight: 60, clientHeight: 40 }, { clientWidth: 100 })).toBe(true);
  });
  it("wraps long unbroken values inside the report instead of pushing past the edge", () => {
    const digest = "a".repeat(128);
    render(<KeyValueReport data={{ result: digest, algorithm: "sha512" }} />);
    expect(screen.getByText(digest).className).toContain("[overflow-wrap:anywhere]");
  });
});

describe("option unit label", () => {
  it("does not add a percent unit to a plain Width label, in English or Khmer", () => {
    expect(keepUnitOnlyWhenAsked("Width", "Width (%)")).toBe("Width");
    expect(keepUnitOnlyWhenAsked("Width (%)", "Width (%)")).toBe("Width (%)");
    expect(localizeCategoryText(translator("en"), "Width")).toBe("Width");
    expect(localizeCategoryText(translator("kh"), "Width")).toBe("ទទឹង");
    expect(localizeCategoryText(translator("en"), "Width (%)")).toBe("Width (%)");
  });
});
