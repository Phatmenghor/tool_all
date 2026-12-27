import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppDatePicker } from "@/components/custom/app-date-picker";
import { AppIconButton } from "@/components/custom/app-icon-button";
import { AppModal, AppModalHeader } from "@/components/custom/app-modal";
import { AppNativeSelect } from "@/components/custom/app-native-select";
import { AppSearchInput } from "@/components/custom/app-search-input";
import { AppSelect } from "@/components/custom/app-select";
import { AppTabs } from "@/components/custom/app-tabs";
import { CustomPagination } from "@/components/shared/common/custom-pagination";
import { Button } from "./button";
import { CardTitle } from "./card";
import { Input } from "./input";

describe("shared control sizes", () => {
  it("aligns default buttons, fields, tabs, and date triggers", () => {
    render(
      <>
        <Button>Apply</Button>
        <AppIconButton label="Settings">+</AppIconButton>
        <Input aria-label="Name" />
        <AppSearchInput aria-label="Filter" />
        <AppSelect aria-label="Category" value="" onValueChange={vi.fn()} options={[]} />
        <AppNativeSelect aria-label="Sort" options={[]} />
        <AppDatePicker value="" onChange={vi.fn()} placeholder="Choose date" />
        <AppTabs items={[{ value: "one", label: "First" }]} value="one" onValueChange={vi.fn()} />
      </>,
    );

    for (const label of ["Apply", "Settings", "Name", "Filter", "Category", "Sort", "Choose date", "First"]) {
      const control = screen.getByRole(
        ({ Name: "textbox", Filter: "searchbox", Category: "combobox", Sort: "combobox", First: "tab" } as Record<string, string>)[label] ??
          "button",
        { name: label },
      );
      expect(control).toHaveClass("h-[var(--control-md)]", "coarse:min-h-[var(--touch-target)]");
    }
    expect(screen.getByRole("button", { name: "Settings" })).toHaveClass("w-[var(--control-md)]", "coarse:min-w-[var(--touch-target)]");
  });

  it.each(["sm", "md", "lg"] as const)("uses the %s token for buttons, selects, and pagination", (size) => {
    render(
      <>
        <Button size={size === "md" ? "default" : size}>Apply</Button>
        <AppSelect aria-label="Category" size={size} value="" onValueChange={vi.fn()} options={[]} />
        <CustomPagination size={size} currentPage={2} totalPages={3} onPageChange={vi.fn()} />
      </>,
    );

    for (const control of screen.getAllByRole("button")) {
      expect(control).toHaveClass(`h-[var(--control-${size})]`, "coarse:min-h-[var(--touch-target)]");
    }
    expect(screen.getByRole("combobox", { name: "Category" })).toHaveClass(`h-[var(--control-${size})]`);
  });

  it("exposes the full card and dialog title when the visible text truncates", () => {
    const title = "A long title that needs to fit on one line";
    render(
      <>
        <CardTitle>{title}</CardTitle>
        <AppModal open onClose={vi.fn()}>
          <AppModalHeader title={title} />
        </AppModal>
      </>,
    );

    for (const heading of screen.getAllByTitle(title)) {
      expect(heading).toHaveClass("truncate");
    }
    expect(screen.getAllByTitle(title)).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Close" })).toHaveClass("h-[var(--control-md)]", "coarse:min-w-[var(--touch-target)]");
  });
});
