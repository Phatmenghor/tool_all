"use client";

/**
 * Free API - searchable, collapsible list of every endpoint, grouped by API area.
 */
import { Operation } from "../store/models/free-api-models";
import contract from "../free-api-contract.json";
import { Translate, input, methodColors } from "./ui";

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
  t: Translate;
}

export default function EndpointSidebar({ selected, search, onSearch, onSelect, t }: Props) {
  const visible = contract.filter((o) => `${o.method} ${o.path}`.toLowerCase().includes(search.toLowerCase()));
  const groups = Object.groupBy(visible, groupOf);
  return (
    <aside className="min-w-0 max-h-[55vh] space-y-2 overflow-auto rounded-2xl border bg-card p-5 lg:max-h-[80vh]">
      <input
        className={input}
        aria-label="Search endpoints"
        placeholder={t("Search endpoints", "ស្វែងរក API")}
        value={search}
        onChange={(e) => onSearch(e.target.value)}
      />
      {Object.entries(groups).map(([name, ops]) => (
        <details key={name} open={!!search || ops?.includes(selected)}>
          <summary className="cursor-pointer text-sm font-semibold">{name}</summary>
          {ops?.map((o) => (
            <button
              key={o.id}
              className={`block w-full break-words rounded p-2 text-left text-xs hover:bg-muted ${o === selected ? "bg-muted" : ""}`}
              onClick={() => onSelect(o.id)}
            >
              <b className={methodColors[o.method]}>{o.method}</b> {o.path.slice(8)}
            </button>
          ))}
        </details>
      ))}
    </aside>
  );
}
