/* Review one tool feedback message (status + internal note) in the shared edit modal, like the other admin forms. */
"use client";

import { useEffect, useState } from "react";
import { EntityFormModal } from "@/components/shared/modal/entity-form-modal";
import { FieldShell, SelectInput, SummaryCard, TextArea } from "@/components/admin/entity-fields";
import { FeedbackStatusBadge, StarRating } from "@/components/admin/feedback-badges";
import { FEEDBACK_STATUS_OPTIONS } from "@/constants/filters";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import type { FeedbackResponseModel, FeedbackStatus } from "@/features/feedback/store/models/response/feedback-response";
import { getErrorMessage } from "@/lib/errors";

type Props = {
  feedback: FeedbackResponseModel | null;
  onClose: () => void;
  onSave: (status: FeedbackStatus, adminNote: string) => Promise<void>;
};

export function FeedbackReviewModal({ feedback: f, onClose, onSave }: Props) {
  const [status, setStatus] = useState<FeedbackStatus>("PENDING");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!f) return;
    setStatus(f.status);
    setNote(f.adminNote ?? "");
    setError(null);
  }, [f]);

  const dirty = !!f && (status !== f.status || note.trim() !== (f.adminNote ?? ""));

  const submit = async (e?: React.BaseSyntheticEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSave(status, note.trim());
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, "Could not save the review"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <EntityFormModal
      isOpen={!!f}
      onClose={onClose}
      isCreate={false}
      entityName="feedback"
      title="Review feedback"
      description={f ? `${f.toolName} · ${dateTimeFormat(f.createdAt)}` : undefined}
      submitLabel="Save review"
      isSubmitting={busy}
      isDirty={dirty}
      error={error}
      onSubmit={submit}
      size="lg"
    >
      {f && (
        <div className="grid grid-cols-1 gap-4">
          <SummaryCard
            items={[
              { label: "Rating", value: <StarRating value={f.rating} /> },
              { label: "From", value: f.contactName || f.contactEmail || "Anonymous" },
              { label: "Current status", value: <FeedbackStatusBadge status={f.status} /> },
            ]}
          />
          <FieldShell label="Message">
            <p
              data-testid="feedback-message"
              className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-border/70 bg-muted/30 p-3 text-sm leading-relaxed"
            >
              {f.message}
            </p>
          </FieldShell>
          <SelectInput
            id="feedback-status"
            label="Status"
            required
            value={status}
            onChange={(v) => setStatus(v as FeedbackStatus)}
            options={FEEDBACK_STATUS_OPTIONS}
            disabled={busy}
          />
          <TextArea
            id="feedback-note"
            label="Internal note"
            value={note}
            onChange={setNote}
            disabled={busy}
            rows={3}
            max={1000}
            placeholder="Only staff can see this (what was done, link to a task...)"
          />
        </div>
      )}
    </EntityFormModal>
  );
}
