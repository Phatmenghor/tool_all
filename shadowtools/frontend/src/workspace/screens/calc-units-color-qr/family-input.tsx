"use client";

/* The input pane for this family: fills empty required fields with the field's own example once (so a live result shows straight away), then the tool's form. */
import { Sparkles } from "lucide-react";
import { AppButton } from "@/components/custom";
import { useEffect, useRef, type ReactNode } from "react";
import { OptionsForm } from "@/components/tools/options-form";
import type { LayoutProps } from "../../lib/types";
import { useWorkspaceStorage } from "../../state/hooks";
import { useMsg } from "./messages";

/** Starter values for generators whose fields have no example of their own. Plain, obviously-sample text. */
export const SAMPLES: Record<string, Record<string, string | number | boolean>> = {
  "barcode-generator": { type: "code128", value: "ST-2026-0001" },
  "wifi-qr-generator": { ssid: "Guest Wi-Fi", security: "WPA", password: "change-me-123" },
  "vcard-qr-generator": {
    firstName: "Sokha",
    lastName: "Chan",
    organization: "Example Co.",
    phone: "+85512345678",
    email: "sokha@example.com",
    website: "https://example.com",
  },
};

/** Optional fields that still need a value for the first result to show. */
const PREFILL_EXTRA: Record<string, string[]> = { "working-days-calculator": ["endDate"] };

const isEmpty = (v: unknown) => v === undefined || v === null || String(v).trim() === "";

/** Input form for the calculator, unit, date and colour families. */
export function FamilyInput(props: LayoutProps & { children?: ReactNode; prefill?: boolean }) {
  const { detail, session, shape, runner, children, prefill = true } = props;
  const { m } = useMsg();
  const { hydrated } = useWorkspaceStorage();
  const latest = useRef(session.values);
  useEffect(() => {
    latest.current = session.values;
  });
  const done = useRef<string | null>(null);
  const slug = detail.tool.slug;
  const fields = detail.definition.options;

  useEffect(() => {
    if (!prefill || !hydrated || done.current === slug) return;
    // Wait one beat: the session applies a share link or saved options right after it has hydrated.
    const timer = window.setTimeout(() => {
      done.current = slug;
      const next = { ...latest.current };
      let changed = false;
      for (const f of fields ?? []) {
        if (
          (f.required || PREFILL_EXTRA[slug]?.includes(f.name)) &&
          ["text", "textarea"].includes(f.type) &&
          f.example &&
          isEmpty(next[f.name])
        ) {
          next[f.name] = f.example;
          changed = true;
        }
      }
      if (changed) session.setValues(next);
    }, 80);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, slug]);

  const sample = SAMPLES[slug];
  const emptyForm =
    sample &&
    Object.keys(sample).every(
      (k) => isEmpty(session.values[k]) || session.values[k] === (fields?.find((f) => f.name === k)?.default ?? ""),
    );
  return (
    <div className="space-y-4">
      {sample && emptyForm && (
        <AppButton
          type="button"
          variant="soft"
          size="sm"
          onClick={() => session.setValues({ ...session.values, ...sample })}
          data-testid="family-sample"
          className="h-7 rounded-full px-3"
        >
          <Sparkles aria-hidden="true" />
          {m("u.trySample")}
        </AppButton>
      )}
      {children ?? (
        <OptionsForm
          fields={shape.formFields}
          values={session.values}
          onChange={session.setValues}
          disabled={runner.running && !shape.live}
          hideFieldExamples
        />
      )}
    </div>
  );
}
