import { translator } from "@/i18n";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const post = vi.fn();
const authGet = vi.fn();
vi.mock("@/utils/axios", () => ({
  axiosClient: { post: (...a: unknown[]) => post(...a) },
  axiosClientWithAuth: { get: (...a: unknown[]) => authGet(...a), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

import { ToolFeedbackSection } from "@/features/feedback/components/tool-feedback-section";
import { FeedbackReviewModal } from "@/components/admin/feedback-review-modal";
import { FeedbackHistory } from "@/components/admin/feedback-history";
import { feedbackTableColumns } from "@/components/tables/feedback-table";
import type { FeedbackResponseModel } from "@/features/feedback/store/models/response/feedback-response";

describe("ToolFeedbackSection (public form)", () => {
  beforeEach(() => {
    post.mockClear();
  });

  it("validates the message and email before sending", async () => {
    render(<ToolFeedbackSection toolSlug="merge-pdf" toolName="Merge PDF" />);
    fireEvent.change(screen.getByLabelText(/Your message/), { target: { value: "hi" } });
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: "not-an-email" } });
    fireEvent.click(screen.getByRole("button", { name: /Send feedback/ }));
    expect(await screen.findByText(/at least 5 characters/)).toBeInTheDocument();
    expect(screen.getByText(/valid email/)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("sends rating and message, then thanks the visitor", async () => {
    post.mockResolvedValue({ data: { data: { id: "1", createdAt: "2026-12-10T00:00:00" } } });
    render(<ToolFeedbackSection toolSlug="merge-pdf" toolName="Merge PDF" />);
    expect(screen.queryByText("What is it about?")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /4 out of 5/ }));
    fireEvent.change(screen.getByLabelText(/Your message/), { target: { value: "  Fails on a 200 page file  " } });
    fireEvent.click(screen.getByRole("button", { name: /Send feedback/ }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post).toHaveBeenCalledWith(
      "/api/v1/public/feedback",
      expect.objectContaining({
        toolSlug: "merge-pdf",
        rating: 4,
        message: "Fails on a 200 page file",
        website: "",
      }),
    );
    expect(post.mock.calls[0][1]).not.toHaveProperty("type");
    expect(await screen.findByText(/Your feedback was sent/)).toBeInTheDocument();
  });

  it("shows the server error and keeps the form", async () => {
    post.mockImplementation(async () => {
      throw Object.assign(new Error("Request failed"), { response: { status: 404, data: { message: "Tool not found" } } });
    });
    render(<ToolFeedbackSection toolSlug="x" toolName="X" />);
    fireEvent.change(screen.getByLabelText(/Your message/), { target: { value: "Something long enough" } });
    fireEvent.click(screen.getByRole("button", { name: /Send feedback/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Tool not found");
    expect(screen.getByTestId("feedback-form")).toBeInTheDocument();
  });
});

const item: FeedbackResponseModel = {
  id: "f1",
  toolSlug: "merge-pdf",
  toolName: "Merge PDF",
  rating: 5,
  message: "Add drag to reorder",
  contactName: "Dara",
  contactEmail: "dara@example.com",
  status: "PENDING",
  isRead: true,
  createdAt: "2026-12-09T10:00:00",
};

describe("FeedbackReviewModal (admin, shared edit modal)", () => {
  it("does not show the history (it lives in the details dialog)", () => {
    render(<FeedbackReviewModal feedback={item} onClose={() => {}} onSave={async () => {}} />);
    expect(screen.queryByTestId("feedback-history")).not.toBeInTheDocument();
  });

  it("shows the message and saves the note only when something changed", async () => {
    authGet.mockResolvedValue({ data: { data: [] } });
    const onSave = vi.fn(async () => {});
    const onClose = vi.fn();
    render(<FeedbackReviewModal feedback={item} onClose={onClose} onSave={onSave} />);
    expect(screen.getByText("Review feedback")).toBeInTheDocument();
    expect(screen.getByTestId("feedback-message")).toHaveTextContent("Add drag to reorder");
    const save = screen.getByRole("button", { name: /Save review/ });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Internal note/), { target: { value: "Shipped" } });
    expect(save).toBeEnabled();
    fireEvent.click(save);
    await waitFor(() => expect(onSave).toHaveBeenCalledWith("PENDING", "Shipped"));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("is closed when there is nothing to review", () => {
    render(<FeedbackReviewModal feedback={null} onClose={() => {}} onSave={async () => {}} />);
    expect(screen.queryByText("Review feedback")).not.toBeInTheDocument();
  });
});

describe("FeedbackHistory (details dialog table)", () => {
  it("lists every status step in the data table, newest first, with who and the note", async () => {
    authGet.mockResolvedValue({
      data: {
        data: [
          { id: "h2", fromStatus: "PENDING", toStatus: "DONE", note: "Shipped", actor: "admin@x.local", createdAt: "2026-12-10T09:00:00" },
          { id: "h1", fromStatus: null, toStatus: "PENDING", note: null, actor: "visitor", createdAt: "2026-12-09T10:00:00" },
        ],
      },
    });
    render(<FeedbackHistory feedbackId="f1" />);
    await waitFor(() => expect(screen.getByText("Shipped")).toBeInTheDocument());
    expect(authGet).toHaveBeenCalledWith("/api/v1/admin/feedback/f1/history");
    const rows = screen.getByTestId("feedback-history").querySelectorAll("tbody tr");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent(/Pending\s*→\s*Done/);
    expect(rows[0]).toHaveTextContent("admin@x.local");
    expect(rows[1]).toHaveTextContent(/Received\s*as\s*Pending/);
    expect(rows[1]).toHaveTextContent("Visitor");
  });
});

describe("feedback table actions", () => {
  it("has only review and delete actions (the table adds the eye itself; viewing marks read)", () => {
    const h = { t: translator("en"), onReview: vi.fn(), onDelete: vi.fn() };
    const actions = feedbackTableColumns(h).find((c) => c.key === "actions")!;
    render(<>{actions.render!(item, 0)}</>);
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(2);
    buttons.forEach((b) => fireEvent.click(b));
    expect(h.onReview).toHaveBeenCalledWith(item);
    expect(h.onDelete).toHaveBeenCalledWith(item);
  });
});
