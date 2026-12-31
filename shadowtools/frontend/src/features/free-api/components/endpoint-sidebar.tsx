"use client";

/* Free API: searchable, collapsible list of every endpoint, grouped by API area. */
import { AppBadge, AppButton, AppCard, AppSearchInput } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { Operation } from "../store/models/free-api-models";
import contract from "../free-api-contract.json";
import { freeApiLabel, methodColors } from "./ui";

/** "ecommerce/products", "movie/movies", "auth", "api-keys" ... taken from the route. */
const groupOf = (op: Operation) => {
  const parts = op.path.split("/");
  return parts.slice(3, ["movie", "ecommerce"].includes(parts[3]) ? 5 : 4).join("/");
};

interface Props {
  selected: Operation;
  search: string;
  onSearch: (value: string) => void;
  onSelect: (id: string) => void;
}

/** Endpoint list with a search box. */
export default function EndpointSidebar({ selected, search, onSearch, onSelect }: Props) {
  const { t } = useOptionalI18n();
  const query = search.trim().toLowerCase();
  const visible = contract.filter((o) => `${o.method} ${o.path}`.toLowerCase().includes(query));
  const groups = Object.groupBy(visible, groupOf);

  return (
    <AppCard className="flex max-h-[55vh] min-w-0 flex-col gap-3 overflow-hidden rounded-2xl p-4 lg:max-h-[80vh]">
      <div className="space-y-1.5">
        <AppSearchInput
          aria-label={t("freeApi.sidebar.search")}
          placeholder={t("freeApi.sidebar.search")}
          clearLabel={t("common.clear")}
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          onClear={() => onSearch("")}
        />
        <p className="text-xs tabular-nums text-muted-foreground">
          {visible.length} / {contract.length} {freeApiLabel(t, "endpointsCount")}
        </p>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-auto pr-0.5">
        {visible.length === 0 ? (
          <div className="space-y-2 rounded-xl border border-dashed border-border px-3 py-6 text-center">
            <p className="text-xs text-muted-foreground">{freeApiLabel(t, "noEndpoints")}</p>
            <AppButton variant="outline" size="sm" onClick={() => onSearch("")}>
              {t("category.clearSearch")}
            </AppButton>
          </div>
        ) : (
          Object.entries(groups).map(([name, ops]) => (
            <details
              key={name}
              open={!!query || ops?.includes(selected)}
              className="rounded-xl border border-border/60 bg-muted/15 px-2 py-1.5"
            >
              <summary className="flex cursor-pointer items-center justify-between gap-2 px-1 py-1 text-xs font-medium text-foreground">
                <span className="min-w-0 truncate">{name}</span>
                <AppBadge soft className="shrink-0 tabular-nums">
                  {ops?.length ?? 0}
                </AppBadge>
              </summary>
              <div className="mt-1 space-y-0.5">
                {ops?.map((o) => (
                  <AppButton
                    key={o.id}
                    variant="ghost"
                    size="sm"
                    aria-current={o === selected ? "true" : undefined}
                    className={cn(
                      "h-auto min-h-[var(--control-sm)] w-full items-start justify-start gap-2 whitespace-normal px-2 py-1.5 text-left text-xs font-normal coarse:min-h-[var(--touch-target)]",
                      o === selected && "bg-accent font-medium text-foreground",
                    )}
                    onClick={() => onSelect(o.id)}
                  >
                    <span className={cn("w-11 shrink-0 font-mono text-xs font-medium", methodColors[o.method])}>{o.method}</span>
                    <span className="min-w-0 break-all font-mono text-xs">{o.path.slice(8)}</span>
                  </AppButton>
                ))}
              </div>
            </details>
          ))
        )}
      </div>
    </AppCard>
  );
}
