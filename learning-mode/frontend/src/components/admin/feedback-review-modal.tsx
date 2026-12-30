/* Review one tool feedback message (status + internal note) in the shared edit modal, like the other admin forms. */
"use client";

import { useEffect, useState } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { EntityFormModal } from "@/components/shared/modal/entity-form-modal";
import { FieldShell, SelectInput, SummaryCard, TextArea } from "@/components/admin/entity-fields";
import { FeedbackStatusBadge, StarRating } from "@/components/admin/feedback-badges";
import { getFeedbackStatusOptions } from "@/constants/filters";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import type { FeedbackResponseModel, FeedbackStatus } from "@/features/feedback/store/models/response/feedback-response";
import { getErrorMessage } from "@/lib/errors";

type Props = {
  feedback: FeedbackResponseModel | null;
  onClose: () => void;
  onSave: (status: FeedbackStatus, adminNote: string) => Promise<void>;
};

/** Dialog to set the status and internal note of a feedback message. */
export function FeedbackReviewModal({ feedback: f, onClose, onSave }: Props) {
  const { t } = useOptionalI18n();
  const [status, setStatus] = useState<FeedbackStatus>("PENDING");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!f) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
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
      setError(getErrorMessage(err, t("admin.feedback.reviewFailed")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <EntityFormModal
      isOpen={!!f}
      onClose={onClose}
      isCreate={false}
      entityName={t("entities.feedback")}
      title={t("admin.feedback.review")}
      description={f ? `${f.toolName} · ${dateTimeFormat(f.createdAt)}` : undefined}
      submitLabel={t("admin.feedback.saveReview")}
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
              { label: t("admin.feedback.rating"), value: <StarRating value={f.rating} /> },
              { label: t("admin.feedback.from"), value: f.contactName || f.contactEmail || t("admin.feedback.anonymous") },
              { label: t("admin.feedback.currentStatus"), value: <FeedbackStatusBadge status={f.status} /> },
            ]}
          />
          <FieldShell label={t("admin.feedback.message")}>
            <p
              data-testid="feedback-message"
              className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-border/70 bg-muted/30 p-3 text-sm leading-relaxed"
            >
              {f.message}
            </p>
          </FieldShell>
          <SelectInput
            id="feedback-status"
            label={t("admin.common.status")}
            required
            value={status}
            onChange={(v) => setStatus(v as FeedbackStatus)}
            options={getFeedbackStatusOptions(t)}
            disabled={busy}
          />
          <TextArea
            id="feedback-note"
            label={t("admin.feedback.internalNote")}
            value={note}
            onChange={setNote}
            disabled={busy}
            rows={3}
            max={1000}
            placeholder={t("admin.feedback.notePlaceholder")}
          />
        </div>
      )}
    </EntityFormModal>
  );
}
