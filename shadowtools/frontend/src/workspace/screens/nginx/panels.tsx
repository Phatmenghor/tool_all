"use client";

/* Output panel for the Nginx tools: the generated text plus one extra tab with what the engine left out (notes) and what its own validator found. */
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { useMemo } from "react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { FormResultLayout } from "../../layouts/form-result";
import type { LayoutProps } from "../../lib/types";
import { ResultPane, type ExtraView } from "../../panels/result-pane";

export interface NginxNote {
  directive: string;
  reason: string;
  message: string;
}

export interface NginxIssue {
  code: string;
  severity: "error" | "warning" | "info";
  message: string;
  line?: number;
  col?: number;
  explanation?: string;
  fix?: string;
}

const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

function Tone({ severity }: { severity: NginxIssue["severity"] }) {
  const Icon = severity === "error" ? AlertTriangle : severity === "warning" ? AlertTriangle : Info;
  return (
    <Icon
      aria-hidden="true"
      className={cn(
        "mt-0.5 size-4 shrink-0",
        severity === "error" ? "text-destructive" : severity === "warning" ? "text-warning" : "text-muted-foreground",
      )}
    />
  );
}

export function NotesView({ meta }: { meta: Record<string, unknown> | undefined }) {
  const { t } = useOptionalI18n();
  const notes = list<NginxNote>(meta?.notes);
  const issues = list<NginxIssue>(meta?.issues);
  return (
    <div className="h-full space-y-4 overflow-auto p-4 text-sm [overflow-wrap:anywhere]" data-testid="nginx-notes">
      <section aria-label={t("studio.nginx.issues")}>
        <h3 className="mb-2 flex items-center gap-2 font-medium">
          {issues.length === 0 ? <CheckCircle2 aria-hidden="true" className="size-4 text-success" /> : null}
          {t("studio.nginx.issues")}
        </h3>
        {issues.length === 0 ? (
          <p className="text-muted-foreground">{t("studio.nginx.noIssues")}</p>
        ) : (
          <ul className="space-y-2">
            {issues.map((i, k) => (
              <li key={k} className="flex gap-2">
                <Tone severity={i.severity} />
                <div className="min-w-0">
                  <p>
                    <span className="sr-only">{t(`studio.scan.sev.${i.severity}`)} </span>
                    <span className="font-mono text-xs text-muted-foreground">{i.code}</span> {i.message}
                    {i.line ? <span className="text-muted-foreground"> ({t("studio.nginx.line", { line: i.line })})</span> : null}
                  </p>
                  {i.fix ? (
                    <p className="text-muted-foreground">
                      {t("studio.nginx.fix")}: {i.fix}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-label={t("studio.nginx.notes")}>
        <h3 className="mb-2 font-medium">{t("studio.nginx.notes")}</h3>
        {notes.length === 0 ? (
          <p className="text-muted-foreground">{t("studio.nginx.noNotes")}</p>
        ) : (
          <ul className="space-y-2">
            {notes.map((n, k) => (
              <li key={k} className="flex gap-2">
                <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <p className="min-w-0">
                  <span className="font-mono text-xs">{n.directive}</span> {n.message}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function NginxOutput(p: LayoutProps) {
  const { t } = useOptionalI18n();
  const meta = p.runner.output?.meta;
  const count = list(meta?.notes).length + list(meta?.issues).length;
  const views = useMemo<ExtraView[]>(
    () =>
      meta && ("notes" in meta || "issues" in meta)
        ? [{ id: "nginx-notes", label: `${t("studio.nginx.notes")}${count ? ` (${count})` : ""}`, render: () => <NotesView meta={meta} /> }]
        : [],
    [meta, count, t],
  );
  return <ResultPane {...p} extraViews={views} />;
}

export const nginxOutput = (p: LayoutProps) => <NginxOutput {...p} />;

function NginxComposeLayout(props: LayoutProps) {
  const { locale } = useOptionalI18n();
  if (props.examples.length > 0) return <FormResultLayout {...props} />;
  const example = {
    label: locale === "kh" ? "កម្មវិធីគំរូជាមួយ HTTPS" : "Example app with HTTPS",
    text: "",
    options: {
      domain: "app.example.com",
      appName: "webapp",
      appImage: "nginx:1.28-alpine",
      appPort: 80,
      tls: true,
      certbot: false,
    },
  };
  return (
    <FormResultLayout
      {...props}
      examples={[example]}
      applyExample={() => props.session.setValues({ ...props.session.values, ...example.options })}
    />
  );
}

export const nginxComposeLayout = (p: LayoutProps) => <NginxComposeLayout {...p} />;
