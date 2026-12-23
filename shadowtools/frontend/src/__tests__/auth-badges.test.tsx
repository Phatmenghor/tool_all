import { translator } from "@/i18n";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/features/auth/store/state/auth-state", () => ({ useAuthState: () => ({ dispatch: vi.fn(), currentUser: null }) }));

import { usersTableColumns } from "@/components/tables/users-table";
import type { AdminUserResponseModel } from "@/features/auth/users/store/models/response/users-response";
import { UserDetailModal } from "@/features/auth/users/components/user-detail-modal";
import { SignInSecuritySummary } from "@/features/auth/account/components/profile-forms";

const base = {
  id: "1",
  email: "a@b.com",
  fullName: "Ann",
  role: "USER",
  status: "ACTIVE",
  adminAccess: false,
} as unknown as AdminUserResponseModel;
const google = { ...base, authProvider: "GOOGLE" as const, emailVerified: true, hasPassword: false, googleLinked: true };
const local = { ...base, authProvider: "LOCAL" as const, emailVerified: false, hasPassword: true, googleLinked: false };
const both = { ...base, authProvider: "BOTH" as const, emailVerified: true, hasPassword: true, googleLinked: true };

function cell(user: AdminUserResponseModel, key: string) {
  const cols = usersTableColumns({
    t: translator("en"),
    data: null,
    handlers: { handleEdit: vi.fn(), handleDelete: vi.fn(), handleResetPassword: vi.fn() },
  });
  return cols.find((c) => c.key === key)!.render!(user, 0);
}

describe("users table sign-in column", () => {
  it("shows Google / Email / Google + Email pills", () => {
    render(
      <div>
        {cell(google, "signIn")}
        {cell(local, "signIn")}
        {cell(both, "signIn")}
      </div>,
    );
    expect(screen.getByTestId("signin-google")).toHaveTextContent("Google");
    expect(screen.getByTestId("signin-email")).toHaveTextContent("Email");
    expect(screen.getByTestId("signin-both")).toHaveTextContent("Google + Email");
  });
  it("does not show an email verification icon inside the users table user cell", () => {
    const { rerender } = render(<div>{cell(google, "user")}</div>);
    expect(screen.queryByTestId("email-verified-mark")).not.toBeInTheDocument();
    rerender(<div>{cell(local, "user")}</div>);
    expect(screen.queryByTestId("email-verified-mark")).not.toBeInTheDocument();
  });
});

describe("user detail modal sign-in block", () => {
  it("Google-only account", () => {
    render(<UserDetailModal user={google} onClose={vi.fn()} onEdit={vi.fn()} />);
    expect(screen.getByTestId("signin-method")).toHaveTextContent("Google");
    expect(screen.getByTestId("google-linked")).toHaveTextContent("Connected");
    expect(screen.getByTestId("email-verified")).toHaveTextContent("Verified");
    expect(screen.getByTestId("password-state")).toHaveTextContent("Not set (Google-only)");
  });
  it("email-only account", () => {
    render(<UserDetailModal user={local} onClose={vi.fn()} onEdit={vi.fn()} />);
    expect(screen.getByTestId("signin-method")).toHaveTextContent("Email & Password");
    expect(screen.getByTestId("google-linked")).toHaveTextContent("Not linked");
    expect(screen.getByTestId("email-verified")).toHaveTextContent("Unverified");
    expect(screen.getByTestId("password-state")).toHaveTextContent("Set");
  });
});

describe("account sign-in & security summary", () => {
  it("Google-only user is told to set a password", () => {
    render(<SignInSecuritySummary user={google} />);
    expect(screen.getByTestId("google-status")).toHaveTextContent("Connected");
    expect(screen.getByTestId("email-status")).toHaveTextContent("Verified");
    expect(screen.getByTestId("password-status")).toHaveTextContent("No password yet");
  });
  it("combined user", () => {
    render(<SignInSecuritySummary user={both} />);
    expect(screen.getByTestId("signin-both")).toBeInTheDocument();
    expect(screen.getByTestId("password-status")).toHaveTextContent("Password set");
  });
  it("email user has Google not connected", () => {
    render(<SignInSecuritySummary user={local} />);
    expect(screen.getByTestId("google-status")).toHaveTextContent("Not connected");
  });
});
