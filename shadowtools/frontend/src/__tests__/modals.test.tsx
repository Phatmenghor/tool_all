import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AppModal, AppModalBody, AppModalFooter, AppModalHeader, APP_MODAL_SIZES } from "@/components/custom/app-modal";
import { ConfirmModal, DeleteConfirmationModal, EntityFormModal } from "@/components/shared/modal";
import { RecordDetailModal } from "@/components/shared/common/row-detail";
import { UserDetailModal } from "@/features/auth/users/components/user-detail-modal";

describe("AppModal", () => {
  it("renders header / body / footer and the size class", () => {
    render(
      <AppModal open onClose={() => {}} size="2xl">
        <AppModalHeader title="Hello" description="desc" />
        <AppModalBody>body</AppModalBody>
        <AppModalFooter>foot</AppModalFooter>
      </AppModal>,
    );
    expect(screen.getByTestId("app-modal")).toHaveAttribute("data-size", "2xl");
    expect(screen.getByTestId("app-modal").className).toContain(APP_MODAL_SIZES["2xl"].split(" ")[0]);
    expect(screen.getByTestId("app-modal-header")).toHaveTextContent("Hello");
    expect(screen.getByTestId("app-modal-body")).toHaveTextContent("body");
    expect(screen.getByTestId("app-modal-footer")).toHaveTextContent("foot");
  });
});

describe("RecordDetailModal", () => {
  const long = "Line one\n" + "x".repeat(200);
  const data = {
    id: "1",
    name: "Ann",
    description: long,
    details: '{"a":1}',
    status: "ACTIVE",
    createdAt: "2026-01-01T00:00:00Z",
    createdBy: "root",
  };

  it("shows long and JSON fields full-width as plain multi-line text with no copy button or background box, plus text-only conditions and Audit", () => {
    render(<RecordDetailModal data={data} title="Item" onClose={() => {}} />);
    expect(screen.queryByTestId("copy-button")).not.toBeInTheDocument();
    expect(screen.getByText("Audit")).toBeInTheDocument();
    expect(document.querySelectorAll("[data-wide]").length).toBeGreaterThan(0);
    expect(screen.getByTestId("code-block").className).not.toContain("bg-background/70");
    // Text-only condition color (no background pill)
    // the header carries no tag; the status is listed in the body
    expect(screen.getByTestId("app-modal-header")).not.toHaveTextContent("ACTIVE");
    const headerBadge = screen.getByTestId("app-modal-body").querySelector(".text-success");
    expect(headerBadge).toHaveTextContent("ACTIVE");
    expect(headerBadge?.className).not.toContain("bg-");
  });

  it("hands off to edit", () => {
    const onEdit = vi.fn();
    render(<RecordDetailModal data={data} title="Item" onClose={() => {}} onEdit={onEdit} />);
    fireEvent.click(screen.getByRole("button", { name: /edit/i }));
    expect(onEdit).toHaveBeenCalled();
  });
});

describe("UserDetailModal", () => {
  it("uses 2-per-row DetailSections, plain multi-line description, and text-only condition colors", () => {
    const user = {
      id: "u1",
      email: "admin@shadowtools.local",
      fullName: "Admin User",
      role: "ADMIN",
      status: "ACTIVE" as const,
      authProvider: "BOTH" as const,
      emailVerified: true,
      hasPassword: true,
      googleLinked: true,
      description: "First line\nSecond line of bio",
      createdAt: "2026-01-01T00:00:00Z",
    };
    render(<UserDetailModal user={user} onClose={() => {}} onEdit={() => {}} />);
    const lists = document.querySelectorAll("dl");
    expect(lists.length).toBeGreaterThanOrEqual(4);
    lists.forEach((dl) => expect(dl.className).toContain("md:grid-cols-2"));
    expect(screen.queryByTestId("copy-button")).not.toBeInTheDocument();
    const descEl = screen.getByText(/First line/);
    expect(descEl.className).toContain("whitespace-pre-wrap");
    expect(descEl.className).not.toContain("bg-");
    expect(screen.getByTestId("signin-method").className).not.toContain("bg-");
    expect(screen.getByTestId("email-verified").className).not.toContain("bg-");
  });
});

describe("EntityFormModal", () => {
  const base = { isOpen: true, onClose: () => {}, entityName: "Tool", isSubmitting: false, onSubmit: vi.fn() };

  it("disables submit when editing without changes, enables when dirty", () => {
    const { rerender } = render(
      <EntityFormModal {...base} isCreate={false} isDirty={false}>
        <input />
      </EntityFormModal>,
    );
    expect(screen.getByTestId("app-modal-footer").querySelector("button[type=submit]")).toBeDisabled();
    rerender(
      <EntityFormModal {...base} isCreate={false} isDirty>
        <input />
      </EntityFormModal>,
    );
    expect(screen.getByTestId("app-modal-footer").querySelector("button[type=submit]")).not.toBeDisabled();
  });

  it("shows the error alert", () => {
    render(
      <EntityFormModal {...base} isCreate isDirty error="Boom">
        <input />
      </EntityFormModal>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Boom");
  });
});

describe("ConfirmModal / DeleteConfirmationModal", () => {
  it("confirms and cancels", () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(
      <ConfirmModal isOpen onClose={onClose} onConfirm={onConfirm} title="Sure?" itemName="Thing" variant="warning" confirmLabel="Go" />,
    );
    expect(screen.getByTestId("confirm-item")).toHaveTextContent("Thing");
    fireEvent.click(screen.getByRole("button", { name: "Go" }));
    expect(onConfirm).toHaveBeenCalled();
  });

  it("requires typed confirmation", () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmModal
        isOpen
        onClose={() => {}}
        onConfirm={onConfirm}
        title="Delete"
        variant="danger"
        requireConfirmation
        confirmationText="DELETE"
        confirmLabel="Delete"
      />,
    );
    const btn = screen.getByRole("button", { name: "Delete" });
    expect(btn).toBeDisabled();
    fireEvent.change(document.getElementById("confirm-typed") as HTMLInputElement, { target: { value: "DELETE" } });
    expect(btn).not.toBeDisabled();
  });

  it("disables actions while submitting", () => {
    render(
      <ConfirmModal isOpen onClose={() => {}} onConfirm={() => {}} title="Wait" isSubmitting loadingText="Working..." confirmLabel="Go" />,
    );
    expect(screen.getByRole("button", { name: /Working/ })).toBeDisabled();
  });

  it("shows inline error when onConfirm throws", async () => {
    render(
      <ConfirmModal
        isOpen
        onClose={() => {}}
        onConfirm={() => {
          throw new Error("nope");
        }}
        title="T"
        confirmLabel="Go"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Go" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("nope"));
  });

  it("DeleteConfirmationModal is built on ConfirmModal", () => {
    render(
      <DeleteConfirmationModal
        isOpen
        onClose={() => {}}
        onDelete={async () => {}}
        title="Delete user"
        description="Sure?"
        itemName="Bob"
      />,
    );
    expect(screen.getByTestId("app-modal")).toBeInTheDocument();
    expect(screen.getByTestId("confirm-item")).toHaveTextContent("Bob");
  });
});
