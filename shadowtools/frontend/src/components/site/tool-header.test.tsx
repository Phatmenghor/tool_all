import { render, screen } from "@testing-library/react";
import { Wrench } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { ToolHeader } from "./tool-header";

vi.mock("@/components/custom/app-link", () => ({ AppLink: (props: React.ComponentProps<"a">) => <a {...props} /> }));

const show = (description: string) =>
  render(<ToolHeader title="T" description={description} visual={{ Icon: Wrench } as never} backHref="/" backLabel="Back" />);

describe("ToolHeader description", () => {
  it("ends a 240 character seeded cut on a whole word", () => {
    const cut = `${"word ".repeat(47)}tha`.padStart(240, "a");
    expect(cut).toHaveLength(240);
    show(cut);
    expect(screen.getByText(/word…$/)).toBeTruthy();
    expect(screen.queryByText(/tha/)).toBeNull();
  });

  it("leaves other descriptions alone", () => {
    show("Formats `JSON` text");
    expect(screen.getByText("Formats JSON text")).toBeTruthy();
  });
});
