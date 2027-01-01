import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RecordDetailModal } from "@/components/shared/common/row-detail";
import { DetailLocaleSwitch } from "@/components/shared/common/detail-locale-switch";

const data = { name: "Git Tools", createdAt: "2026-12-10T09:00:00" };

function Harness({ onClose = () => {} }: { onClose?: () => void }) {
  const [locale, setLocale] = useState<"en" | "kh">("en");
  const node = <DetailLocaleSwitch value={locale} onChange={setLocale} />;
  return <RecordDetailModal data={{ ...data, shown: locale }} title="Details" onClose={onClose} headerActions={node} />;
}

describe("detail dialog header actions", () => {
  it("renders nothing extra in the header when the prop is absent", () => {
    render(<RecordDetailModal data={data} title="Details" onClose={() => {}} />);
    expect(screen.getByTestId("app-modal-header").querySelector("button")).toBeNull();
  });

  it("renders the header action inside the header when provided", () => {
    render(<RecordDetailModal data={data} title="Details" onClose={() => {}} headerActions={<button>Tools</button>} />);
    expect(screen.getByTestId("app-modal-header")).toContainElement(screen.getByRole("button", { name: "Tools" }));
  });

  it("calls the handler when a language is chosen with the mouse", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <RecordDetailModal
        data={data}
        title="Details"
        onClose={() => {}}
        headerActions={<DetailLocaleSwitch value="en" onChange={onChange} />}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Language" }));
    await user.click(await screen.findByRole("menuitem", { name: /ខ្មែរ/ }));
    expect(onChange).toHaveBeenCalledWith("kh");
  });

  it("works with the keyboard and keeps the choice in local state", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.getByText("en")).toBeInTheDocument();
    screen.getByRole("button", { name: "Language" }).focus();
    await user.keyboard("{Enter}");
    await user.click(await screen.findByRole("menuitem", { name: /ខ្មែរ/ }));
    expect(await screen.findByText("kh")).toBeInTheDocument();
  });

  it("shows placeholders, not the record, while it is loading", () => {
    render(<RecordDetailModal data={data} title="Details" onClose={() => {}} loading />);
    expect(screen.queryByText("Git Tools")).toBeNull();
  });

  it("still closes with Escape", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Harness onClose={onClose} />);
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });
});
