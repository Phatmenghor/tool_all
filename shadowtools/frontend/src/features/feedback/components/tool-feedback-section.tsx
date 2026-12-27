"use client";

/* Public "Send feedback" card on every tool page: 1-5 stars, message, optional name and email. */
import { FormEvent, useState } from "react";
import { CheckCircle2, Loader2, MessageSquareHeart, Send, Star } from "lucide-react";
import { AppTextarea } from "@/components/custom/app-textarea";
import { AppLabel } from "@/components/custom/app-label";
import { AppButton, AppInput, AppToggleButton } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { submitFeedback } from "@/features/feedback/store/thunks/feedback-thunks";

const MAX = 2000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Public feedback card on a tool page: rating, message, optional contact. */
export function ToolFeedbackSection({ toolSlug, toolName }: { toolSlug: string; toolName: string }) {
  const { t, locale } = useOptionalI18n();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<{ message?: string; email?: string; form?: string }>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const reset = () => {
    setRating(0);
    setMessage("");
    setName("");
    setEmail("");
    setErrors({});
    setSent(false);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (message.trim().length < 5) next.message = t("feedback.errMessage");
    if (email.trim() && !EMAIL.test(email.trim())) next.email = t("feedback.errEmail");
    setErrors(next);
    if (Object.keys(next).length) return;
    setSending(true);
    try {
      await submitFeedback({
        toolSlug,
        rating: rating || undefined,
        message: message.trim(),
        contactName: name.trim() || undefined,
        contactEmail: email.trim() || undefined,
        locale,
        website,
      });
      setSent(true);
    } catch (err) {
      setErrors({ form: getErrorMessage(err, t("feedback.errSend")) });
    } finally {
      setSending(false);
    }
  };

  const shown = hover || rating;

  return (
    <section
      id="feedback"
      aria-labelledby="feedback-title"
      className="shadow-2xs scroll-mt-24 rounded-2xl border border-border bg-card p-4 sm:p-6"
    >
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary" aria-hidden="true">
          <MessageSquareHeart className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 id="feedback-title" className="text-lg font-semibold sm:text-xl">
            {t("feedback.title")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("feedback.subtitle", { tool: toolName })}</p>
        </div>
      </div>

      {sent ? (
        <div
          role="status"
          className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-8 text-center"
        >
          <CheckCircle2 className="h-10 w-10 text-green-600" aria-hidden="true" />
          <p className="font-medium">{t("feedback.thanks")}</p>
          <p className="max-w-md text-sm text-muted-foreground">{t("feedback.thanksHint")}</p>
          <AppButton type="button" variant="outline" size="sm" onClick={reset}>
            {t("feedback.another")}
          </AppButton>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-4" data-testid="feedback-form">
          <div className="space-y-2">
            <span id="fb-rating" className="text-xs font-medium text-muted-foreground">
              {t("feedback.rating")}
            </span>
            <div
              className="flex flex-wrap items-center gap-1"
              role="radiogroup"
              aria-labelledby="fb-rating"
              onMouseLeave={() => setHover(0)}
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <AppToggleButton
                  key={n}
                  role="radio"
                  active={rating === n}
                  aria-label={t("feedback.stars", { n })}
                  onMouseEnter={() => setHover(n)}
                  onClick={() => setRating(rating === n ? 0 : n)}
                  className="rounded p-0.5 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Star
                    className={cn("h-7 w-7", n <= shown ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40")}
                    aria-hidden="true"
                  />
                </AppToggleButton>
              ))}
              <span className="ml-2 text-sm tabular-nums text-muted-foreground">{rating ? `${rating}/5` : t("feedback.optional")}</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <AppLabel htmlFor="fb-message" className="text-xs font-medium text-muted-foreground">
                {t("feedback.message")} <span className="text-destructive">*</span>
              </AppLabel>
              <span className={cn("text-xs tabular-nums", message.length > MAX - 100 ? "text-destructive" : "text-muted-foreground")}>
                {message.length}/{MAX}
              </span>
            </div>
            <AppTextarea
              id="fb-message"
              value={message}
              maxLength={MAX}
              rows={4}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t("feedback.placeholder")}
              aria-invalid={!!errors.message}
              className={cn("resize-y", errors.message && "border-destructive")}
            />
            {errors.message && <p className="text-sm text-destructive">{errors.message}</p>}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <AppLabel htmlFor="fb-name" className="text-xs font-medium text-muted-foreground">
                {t("feedback.name")}
              </AppLabel>
              <AppInput
                id="fb-name"
                value={name}
                maxLength={100}
                autoComplete="name"
                onChange={(e) => setName(e.target.value)}
                placeholder={t("feedback.optional")}
              />
            </div>
            <div className="space-y-2">
              <AppLabel htmlFor="fb-email" className="text-xs font-medium text-muted-foreground">
                {t("feedback.email")}
              </AppLabel>
              <AppInput
                id="fb-email"
                type="email"
                value={email}
                maxLength={255}
                autoComplete="email"
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t("feedback.emailHint")}
                aria-invalid={!!errors.email}
                className={cn(errors.email && "border-destructive")}
              />
              {errors.email && <p className="text-sm text-destructive">{errors.email}</p>}
            </div>
          </div>

          {/* Honeypot: hidden from people and screen readers, bots tend to fill it. */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label htmlFor="fb-website">{t("site.honeypotWebsite")}</label>
            <AppInput id="fb-website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
          </div>

          {errors.form && (
            <p role="alert" className="text-sm text-destructive">
              {errors.form}
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">{t("feedback.privacy")}</p>
            <AppButton type="submit" disabled={sending} className="gap-2 sm:min-w-36">
              {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
              {sending ? t("feedback.sending") : t("feedback.send")}
            </AppButton>
          </div>
        </form>
      )}
    </section>
  );
}
