"use client";

/* Free API: one product's endpoints as expandable rows. The open row holds its request form and response. */
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { AppBadge, AppButton, AppCard, AppSearchInput } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import contract from "../free-api-contract.json";
import { Operation } from "../store/models/free-api-models";
import PlaygroundPanel from "./playground-panel";
import { freeApiLabel, methodBadgeColors, Product, productOf } from "./ui";

/** "products", "movies", "auth" ... the resource a route belongs to. */
const groupOf = (op: Operation) => {
  const parts = op.path.split("/");
  return parts[productOf(op.path) ? 4 : 3];
};

interface Props {
  product: Product;
  /** The open endpoint; empty when every row is closed. */
  openId: string;
  onOpen: (id: string) => void;
  apiKey: string;
  onApiKey: (value: string) => void;
}

export default function EndpointList({ product, openId, onOpen, apiKey, onApiKey }: Props) {
  const { t } = useOptionalI18n();
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  // the product's own resources first, then the ones both APIs share (sign in, files, sandbox ...)
  const visible = contract
    .filter((o) => (productOf(o.path) ?? product) === product)
    .filter((o) => `${o.method} ${o.path}`.toLowerCase().includes(query))
    .sort((a, b) => Number(!productOf(a.path)) - Number(!productOf(b.path)));
  const groups = Object.entries(Object.groupBy(visible, groupOf));

  return (
    <div className="min-w-0 space-y-3">
      <AppSearchInput
        aria-label={t("freeApi.sidebar.search")}
        placeholder={t("freeApi.sidebar.search")}
        clearLabel={t("common.clear")}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        onClear={() => setSearch("")}
      />
      {groups.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{freeApiLabel(t, "noEndpoints")}</p>}
      {groups.map(([name, ops = []]) => (
        <AppCard key={name} className="min-w-0 rounded-2xl p-0">
          <details className="group" open={!!query || ops.some((o) => o.id === openId)}>
            <summary className="flex min-h-[var(--touch-target)] cursor-pointer list-none items-center gap-2 px-4 py-2 text-sm font-semibold capitalize [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1 truncate">{name.replaceAll("-", " ")}</span>
              <AppBadge soft className="tabular-nums">
                {ops.length}
              </AppBadge>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden="true" />
            </summary>
            <ul className="divide-y divide-border/60 border-t border-border/60">
              {ops.map((o) => {
                const open = o.id === openId;
                return (
                  <li key={o.id}>
                    <AppButton
                      variant="ghost"
                      aria-expanded={open}
                      className={cn("h-auto min-h-[var(--touch-target)] w-full justify-start gap-3 whitespace-normal rounded-none px-4 py-2 text-left font-normal", open && "bg-accent")}
                      onClick={() => onOpen(open ? "" : o.id)}
                    >
                      <AppBadge variant="outline" className={cn("w-16 shrink-0 justify-center font-mono", methodBadgeColors[o.method])}>
                        {o.method}
                      </AppBadge>
                      <span className="min-w-0 flex-1 break-all font-mono text-xs">{o.path.slice(7)}</span>
                      <ChevronRight className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} aria-hidden="true" />
                    </AppButton>
                    {open && (
                      <div className="border-t border-border/60 p-4">
                        <PlaygroundPanel key={o.id} op={o} docs={false} hideKey apiKey={apiKey} onApiKey={onApiKey} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </details>
        </AppCard>
      ))}
    </div>
  );
}
