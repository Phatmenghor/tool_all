import { describe, expect, it, vi, beforeAll } from "vitest";
import userEvent from "@testing-library/user-event";
import { render, screen } from "@testing-library/react";
import { AppTimezoneSelect } from "@/components/custom";
import {
  detectBrowserTimezone,
  filterTimezoneOptions,
  getUtcOffsetOptions,
  getWorldTimezones,
} from "@/lib/timezones";

describe("world timezone library (@/lib/timezones)", () => {
  it("lists worldwide IANA timezones including UTC, Asia/Phnom_Penh, America/New_York, and Europe/London", () => {
    const zones = getWorldTimezones();
    const values = new Set(zones.map((z) => z.value));
    expect(zones.length).toBeGreaterThan(40);
    expect(values.has("UTC")).toBe(true);
    expect(values.has("Asia/Phnom_Penh")).toBe(true);
    expect(values.has("America/New_York")).toBe(true);
    expect(values.has("Europe/London")).toBe(true);
  });

  it("lists all standard UTC offsets (-12:00..+14:00) including fractional offsets and matches world cities", () => {
    const offsets = getUtcOffsetOptions();
    const values = new Set(offsets.map((o) => o.value));
    expect(values.has("UTC")).toBe(true);
    expect(values.has("-12:00")).toBe(true);
    expect(values.has("+05:30")).toBe(true);
    expect(values.has("+05:45")).toBe(true);
    expect(values.has("+07:00")).toBe(true);
    expect(values.has("+14:00")).toBe(true);

    const phnomPenhMatches = filterTimezoneOptions(offsets, "Phnom Penh");
    expect(phnomPenhMatches.some((o) => o.value === "+07:00")).toBe(true);

    const indiaMatches = filterTimezoneOptions(offsets, "India");
    expect(indiaMatches.some((o) => o.value === "+05:30")).toBe(true);
  });

  it("detects browser timezone cleanly", () => {
    const local = detectBrowserTimezone();
    expect(local.iana).toBeTruthy();
    expect(local.offsetLabel).toMatch(/^UTC([+-]\d{2}:\d{2})$/);
  });
});

describe("AppTimezoneSelect (@/components/custom)", () => {
  beforeAll(() => {
    if (!HTMLElement.prototype.scrollIntoView) {
      HTMLElement.prototype.scrollIntoView = () => undefined;
    }
  });

  it("searches worldwide cities in offset mode and selects the matching UTC offset", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<AppTimezoneSelect mode="offset" value="UTC" onChange={onChange} aria-label="UTC offset" />);

    const trigger = screen.getByTestId("timezone-select-trigger");
    expect(trigger).toHaveTextContent("UTC+00:00 (UTC)");

    await user.click(trigger);
    const searchInput = await screen.findByTestId("timezone-search-input");
    await user.type(searchInput, "Phnom Penh");

    const plus7Option = await screen.findByRole("option", { name: /UTC\+07:00/i });
    await user.click(plus7Option);
    expect(onChange).toHaveBeenCalledWith("+07:00");
  });

  it("supports 1-click Use my timezone button in offset mode", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const expected = detectBrowserTimezone().offset;

    render(<AppTimezoneSelect mode="offset" value="-05:00" onChange={onChange} aria-label="UTC offset" />);

    await user.click(screen.getByTestId("timezone-select-trigger"));
    await user.click(await screen.findByTestId("timezone-use-local"));
    expect(onChange).toHaveBeenCalledWith(expected);
  });

  it("searches worldwide IANA timezones in iana mode", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<AppTimezoneSelect mode="iana" value="UTC" onChange={onChange} aria-label="Time zone" />);

    await user.click(screen.getByTestId("timezone-select-trigger"));
    const searchInput = await screen.findByTestId("timezone-search-input");
    await user.type(searchInput, "Tokyo");

    const tokyoOption = await screen.findByRole("option", { name: /Asia\/Tokyo/i });
    await user.click(tokyoOption);
    expect(onChange).toHaveBeenCalledWith("Asia/Tokyo");
  });
});
