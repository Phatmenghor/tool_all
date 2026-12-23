"use client";

/* Free API: searchable, collapsible list of every endpoint, grouped by API area. */
import { AppButton, AppCard, AppInput } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { Operation } from "../store/models/free-api-models";
import contract from "../free-api-contract.json";
import { methodColors } from "./ui";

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
  const visible = contract.filter((o) => `${o.method} ${o.path}`.toLowerCase().includes(search.toLowerCase()));
  const groups = Object.groupBy(visible, groupOf);
  return (
    <AppCard className="max-h-[55vh] min-w-0 space-y-2 overflow-auto rounded-2xl p-5 lg:max-h-[80vh]">
      <AppInput
        aria-label={t("freeApi.sidebar.search")}
        placeholder={t("freeApi.sidebar.search")}
        value={search}
        onChange={(e) => onSearch(e.target.value)}
      />
      {Object.entries(groups).map(([name, ops]) => (
        <details key={name} open={!!search || ops?.includes(selected)}>
          <summary className="cursor-pointer text-sm font-semibold">{name}</summary>
          {ops?.map((o) => (
            <AppButton
              key={o.id}
              variant="ghost"
              size="sm"
              className={cn(
                "h-auto w-full justify-start whitespace-normal break-words p-2 text-left text-xs",
                o === selected && "bg-muted",
              )}
              onClick={() => onSelect(o.id)}
            >
              <b className={methodColors[o.method]}>{o.method}</b> {o.path.slice(8)}
            </AppButton>
          ))}
        </details>
      ))}
    </AppCard>
  );
}
