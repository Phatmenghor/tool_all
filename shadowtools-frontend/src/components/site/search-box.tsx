"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/constants/app-routes/routes";
import { useI18n } from "@/context/i18n-provider";

export function SearchBox({ placeholder, size = "md", initial = "" }: { placeholder: string; size?: "md" | "lg"; initial?: string }) {
  const router = useRouter();
  const { t } = useI18n();
  const [q, setQ] = useState(initial);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = q.trim();
    router.push(v ? `${ROUTES.PUBLIC.SEARCH}?q=${encodeURIComponent(v)}` : ROUTES.PUBLIC.TOOLS);
  };

  if (size === "lg") {
    return (
      <form onSubmit={submit} role="search" className="relative flex w-full items-center">
        <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.85} aria-hidden="true" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          maxLength={100}
          className="h-12 rounded-xl border-[var(--border-subtle-hex)] bg-[var(--bg-surface)] pl-10 pr-28 text-sm shadow-sm focus-visible:ring-[var(--brand-primary)]"
        />
        <Button
          type="submit"
          className="absolute right-1.5 h-9 rounded-lg bg-[var(--brand-primary)] px-5 text-sm font-medium text-white hover:bg-[var(--brand-hover)]"
        >
          {t("common.search")}
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={submit} role="search" className="relative flex w-full items-center">
      <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.85} aria-hidden="true" />
      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={100}
        className="h-9 rounded-xl border-[var(--border-subtle-hex)] bg-[var(--bg-surface)] pl-9 text-sm"
      />
    </form>
  );
}
