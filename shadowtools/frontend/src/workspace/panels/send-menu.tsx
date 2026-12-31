"use client";

/* "Send to": hands the result to another compatible tool, which opens with it already filled in. */
import {
  AppDropdownMenu as DropdownMenu,
  AppDropdownMenuContent as DropdownMenuContent,
  AppDropdownMenuItem as DropdownMenuItem,
  AppDropdownMenuLabel as DropdownMenuLabel,
  AppDropdownMenuTrigger as DropdownMenuTrigger,
} from "@/components/custom";
import { Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useOptionalI18n } from "@/context/i18n-provider";
import { HANDOFF_MAX_CHARS, sendTargetsFor, stashHandoff, type ResultKind } from "../lib/send-to";
import { PaneButton } from "./pane-frame";

/** Menu that sends a result to another tool. */
export function SendMenu({ slug, text, kind }: { slug: string; text: string; kind: ResultKind }) {
  const { t } = useOptionalI18n();
  const router = useRouter();
  const targets = sendTargetsFor(kind, slug);
  // A translated name under studio.send.<slug> wins over the English label.
  const labelOf = (x: { slug: string; label: string }) => {
    const key = `studio.send.${x.slug}`;
    const v = t(key);
    return v === key ? x.label : v;
  };
  if (!text || targets.length === 0) return null;
  const tooBig = text.length > HANDOFF_MAX_CHARS;

  const go = (target: string) => {
    if (!stashHandoff(target, text)) {
      toast.error(t("studio.sendTooBig"));
      return;
    }
    router.push(`/${target}`);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <PaneButton icon={<Send />} disabled={tooBig} title={tooBig ? t("studio.sendTooBig") : undefined} testId="result-send">
          {t("studio.sendTo")}
        </PaneButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuLabel className="text-xs text-muted-foreground">{t("studio.sendTo")}</DropdownMenuLabel>
        {targets.map((x) => (
          <DropdownMenuItem key={x.slug} onSelect={() => go(x.slug)} data-testid={`send-${x.slug}`}>
            {labelOf(x)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
