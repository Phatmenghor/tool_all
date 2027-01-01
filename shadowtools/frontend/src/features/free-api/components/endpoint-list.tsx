"use client";

/* Free API: one product's endpoints on the left, the selected one's request and response on the right. */
import { ChevronRight } from "lucide-react";
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AppButton, AppCard, AppSearchInput } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import contract from "../free-api-contract.json";
import { Operation } from "../store/models/free-api-models";
import ListResizer, { useListWidth } from "./list-resizer";
import PlaygroundPanel from "./playground-panel";
import { freeApiLabel, methodColors, Product, PRODUCT_OPERATION, productOf } from "./ui";

/** "products", "movies", "auth" ... the resource a route belongs to. */
const groupOf = (op: Operation) => {
  const parts = op.path.split("/");
  return parts[productOf(op.path) ? 4 : 3];
};

/** Resources in the order you would build them: master data first, then what depends on it. */
const STEPS: Record<Product, string[]> = {
  ecommerce: [
    "categories",
    "brands",
    "products",
    "banners",
    "coupons",
    "addresses",
    "carts",
    "cart-items",
    "checkout",
    "orders",
    "order-items",
    "payments",
    "reviews",
    "wishlists",
    "dashboard",
  ],
  movie: [
    "genres",
    "countries",
    "directors",
    "actors",
    "movies",
    "banners",
    "watchlists",
    "continue-watching",
    "histories",
    "favorites",
    "ratings",
    "reviews",
    "comments",
    "dashboard",
  ],
};
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

/** The calls most people want first, pinned above the resource groups. */
const POPULAR: Record<Product, string[]> = {
  ecommerce: ["categories", "brands", "products", "products/{id}", "orders"]
    .map((x) => `get ecommerce/${x}`)
    .concat("post ecommerce/products", "post ecommerce/checkout"),
  movie: ["genres", "directors", "actors", "movies", "movies/{id}"]
    .map((x) => `get movie/${x}`)
    .concat("post movie/movies", "post movie/reviews"),
};
const callOf = (op: Operation) => `${op.method.toLowerCase()} ${op.path.slice("/api/v1/".length)}`;

interface Props {
  product: Product;
  /** The endpoint shown on the right. */
  openId: string;
  onOpen: (id: string) => void;
  apiKey: string;
  onApiKey: (value: string) => void;
  /** Shown under the preview in the right column, so the list stays pinned beside it. */
  children?: ReactNode;
}

export default function EndpointList({ product, openId, onOpen, apiKey, onApiKey, children }: Props) {
  const { t } = useOptionalI18n();
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const preview = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const { width, track } = useListWidth();
  const selected = contract.find((o) => o.id === openId) ?? contract.find((o) => o.id === PRODUCT_OPERATION[product])!;

  /** Brings the preview into view when it sits under the list (narrow screens) or its top is scrolled past. */
  function choose(id: string) {
    onOpen(id);
    if (window.innerWidth < 1024 || (preview.current?.getBoundingClientRect().top ?? 0) < 0)
      requestAnimationFrame(() => preview.current?.scrollIntoView?.({ behavior: "smooth" }));
  }
  // the product's own resources in step order, then the ones both APIs share (sign in, files, sandbox ...)
  const step = (o: Operation) => {
    const at = productOf(o.path) ? STEPS[product].indexOf(groupOf(o)) : -1;
    return at < 0 ? STEPS[product].length : at;
  };
  const visible = contract
    .filter((o) => (productOf(o.path) ?? product) === product)
    .filter((o) => `${o.method} ${o.path}`.toLowerCase().includes(query))
    .sort((a, b) => step(a) - step(b) || METHODS.indexOf(a.method) - METHODS.indexOf(b.method));
  const popular = POPULAR[product].flatMap((call) => visible.filter((o) => callOf(o) === call));
  const groups: [string, Operation[]][] = [
    // a search already narrows the list, so nothing is repeated at the top then
    ...(!query && popular.length ? [[t("freeApi.sidebar.popular"), popular] as [string, Operation[]]] : []),
    ...Object.entries(Object.groupBy(visible, groupOf)).map(([name, ops = []]) => [name, ops] as [string, Operation[]]),
  ];

  return (
    // wide screens: the list stays in view with its own scroll; the right column scrolls with the page
    <div
      className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-3 lg:grid-cols-[var(--list-track)_0.75rem_minmax(0,1fr)] lg:gap-x-0"
      style={{ "--list-track": track } as CSSProperties}
    >
      <AppCard
        ref={list}
        className="flex max-h-[34dvh] min-h-0 min-w-0 flex-col gap-1.5 overflow-hidden rounded-2xl p-2 sm:max-h-[45dvh] lg:sticky lg:top-[calc(var(--header-height)+0.75rem)] lg:max-h-[calc(100dvh-var(--header-height)-1.5rem)]"
      >
        <AppSearchInput
          aria-label={t("freeApi.sidebar.search")}
          className="h-[var(--control-sm)]"
          placeholder={t("freeApi.sidebar.search")}
          clearLabel={t("common.clear")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onClear={() => setSearch("")}
        />
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {groups.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{freeApiLabel(t, "noEndpoints")}</p>}
          {groups.map(([name, ops]) => (
            <details key={name} className="group" open>
              <summary className="flex min-h-[var(--control-sm)] cursor-pointer list-none items-center gap-2 rounded-lg px-2 text-xs font-medium capitalize hover:bg-muted/50 coarse:min-h-[var(--touch-target)] [&::-webkit-details-marker]:hidden">
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate">
                  {STEPS[product].includes(name) && (
                    <span className="tabular-nums text-muted-foreground">{STEPS[product].indexOf(name) + 1}. </span>
                  )}
                  {name.replaceAll("-", " ")}
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">{ops.length}</span>
              </summary>
              <ul className="pl-3">
                {ops.map((o) => (
                  <li key={o.id}>
                    <AppButton
                      variant="ghost"
                      size="sm"
                      aria-current={o === selected ? "true" : undefined}
                      className={cn(
                        "h-auto min-h-[var(--control-sm)] w-full justify-start gap-2 whitespace-normal px-2 py-1 text-left font-normal coarse:min-h-[var(--touch-target)]",
                        o === selected && "bg-accent font-medium",
                      )}
                      onClick={() => choose(o.id)}
                    >
                      <span className={cn("w-11 shrink-0 font-mono text-xs font-semibold", methodColors[o.method])}>{o.method}</span>
                      <span className="min-w-0 flex-1 break-all font-mono text-xs">{o.path.slice(7)}</span>
                    </AppButton>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </AppCard>
      <ListResizer width={width} list={list} label={t("freeApi.sidebar.resize")} />
      <div ref={preview} className="min-w-0 scroll-mt-[calc(var(--header-height)+0.75rem)] space-y-3">
        <PlaygroundPanel key={selected.id} op={selected} docs={false} hideKey apiKey={apiKey} onApiKey={onApiKey} />
        {children}
      </div>
    </div>
  );
}
