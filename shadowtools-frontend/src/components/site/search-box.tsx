"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/constants/app-routes/routes";

export function SearchBox({ placeholder, size = "md", initial = "" }: { placeholder: string; size?: "md" | "lg"; initial?: string }) {
  const router = useRouter();
  const [q, setQ] = useState(initial);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = q.trim();
    router.push(v ? `${ROUTES.PUBLIC.SEARCH}?q=${encodeURIComponent(v)}` : ROUTES.PUBLIC.TOOLS);
  };
  return (
    <form onSubmit={submit} role="search" className="flex w-full gap-2">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          maxLength={100}
          className={size === "lg" ? "h-12 pl-10 text-base" : "h-9 pl-9"}
        />
      </div>
      {size === "lg" && (
        <Button type="submit" size="lg" className="h-12 px-6">
          Search
        </Button>
      )}
    </form>
  );
}
