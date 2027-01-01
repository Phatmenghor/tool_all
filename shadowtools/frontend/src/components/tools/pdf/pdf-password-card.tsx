"use client";

/** Pdf password card component (pdf area). */
import { useState } from "react";
import { AlertTriangle, Eye, EyeOff, Lock, LockOpen } from "lucide-react";
import { AppAlert, AppButton, AppIconButton, AppInput } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";

interface PdfPasswordCardProps {
  /** Unique per file: used for the error message id. */
  id: string;
  fileName: string;
  value: string;
  onChange: (value: string) => void;
  onUnlock: () => void;
  /** The last password tried was wrong. */
  wrong?: boolean;
  /** Any other problem while opening the file (not a wrong password). */
  error?: string;
  unlocking?: boolean;
  disabled?: boolean;
}

/** The one "this PDF is locked" card every PDF tool shows: password box with show/hide, Unlock, and a clear wrong-password state. */
export function PdfPasswordCard({ id, fileName, value, onChange, onUnlock, wrong, error, unlocking, disabled }: PdfPasswordCardProps) {
  const { t } = useOptionalI18n();
  const [show, setShow] = useState(false);
  const message = wrong ? t("pdfMeta.wrongPassword") : error;
  const bad = !!message && !unlocking;

  return (
    <div
      data-testid="pdf-password-card"
      className={cn(
        "mt-1.5 rounded-2xl border p-3 sm:p-3.5",
        bad ? "border-destructive/40 bg-destructive/5" : "border-warning/30 bg-warning/5",
      )}
    >
      <div className="flex items-start gap-2.5">
        <span
          className={cn(
            "icon-tile flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
            bad ? "bg-destructive/10 text-destructive" : "bg-warning/10 text-warning",
          )}
          aria-hidden="true"
        >
          <Lock className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium">{t("pdfMeta.lockedTitle")}</p>
          <p className="text-xs text-muted-foreground">{t("pdfMeta.lockedHint")}</p>
        </div>
      </div>
      <form
        className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start"
        onSubmit={(e) => {
          e.preventDefault();
          if (value) onUnlock();
        }}
      >
        <div className="relative w-full sm:max-w-xs">
          <AppInput
            type={show ? "text" : "password"}
            autoComplete="off"
            aria-label={`${t("pdfMeta.passwordPlaceholder")} ${fileName}`}
            aria-invalid={bad || undefined}
            aria-describedby={bad ? `${id}-pw-error` : undefined}
            placeholder={t("pdfMeta.passwordPlaceholder")}
            value={value}
            disabled={disabled || unlocking}
            onChange={(e) => onChange(e.target.value)}
            className={cn("h-[var(--control-md)] pr-9 text-sm", bad && "border-destructive focus-visible:ring-destructive/40")}
          />
          <AppIconButton
            bare
            disabled={disabled || unlocking}
            aria-pressed={show}
            className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
            label={show ? t("pdfMeta.hidePassword") : t("pdfMeta.showPassword")}
            onClick={() => setShow((s) => !s)}
          >
            {show ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
          </AppIconButton>
        </div>
        <AppButton
          type="submit"
          size="sm"
          className="h-[var(--control-md)] w-full shrink-0 gap-1.5 px-4 sm:w-auto"
          leftIcon={<LockOpen className="h-3.5 w-3.5" aria-hidden="true" />}
          loading={!!unlocking}
          disabled={disabled || !value}
        >
          {t("pdfMeta.unlockBtn")}
        </AppButton>
      </form>
      {bad && (
        <AppAlert look="compact" id={`${id}-pw-error`} className="mt-2">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {message}
        </AppAlert>
      )}
    </div>
  );
}
