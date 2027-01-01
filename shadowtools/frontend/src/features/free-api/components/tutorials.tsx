"use client";

/* Free API: the 19 beginner tutorials; each points at a real endpoint in the playground. */
import { ArrowRight } from "lucide-react";
import { AppCard, AppLink } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { panel } from "./ui";

/** Tutorials by topic: [group key, [message key under freeApi.tutorials.items, playground operation id][]] */
const GROUPS: [string, [string, string][]][] = [
  [
    "products",
    [
      ["products", "get_api_v1_ecommerce_products_all"],
      ["productsPaged", "get_api_v1_ecommerce_products"],
      ["productsAll", "get_api_v1_ecommerce_products_all"],
      ["search", "get_api_v1_ecommerce_products"],
      ["createProduct", "post_api_v1_ecommerce_products"],
      ["updateProduct", "put_api_v1_ecommerce_products_id"],
      ["deleteProduct", "delete_api_v1_ecommerce_products_id"],
    ],
  ],
  [
    "accounts",
    [
      ["createKey", "post_api_v1_api_keys"],
      ["register", "post_api_v1_auth_register"],
      ["login", "post_api_v1_auth_login"],
      ["createRoles", "post_api_v1_roles"],
      ["assignRoles", "patch_api_v1_users_id"],
    ],
  ],
  [
    "shop",
    [
      ["upload", "post_api_v1_files_upload"],
      ["cart", "post_api_v1_ecommerce_carts"],
      ["order", "post_api_v1_ecommerce_orders"],
    ],
  ],
  [
    "movies",
    [
      ["movie", "post_api_v1_movie_movies"],
      ["watchlist", "post_api_v1_movie_watchlists"],
    ],
  ],
  [
    "data",
    [
      ["extend", "post_api_v1_api_keys_id_extend"],
      ["reset", "post_api_v1_sandbox_reset"],
    ],
  ],
];

/** Numbered tutorials in collapsible topics; the first is open. */
export default function Tutorials() {
  const { t } = useOptionalI18n();
  return (
    <AppCard className={panel}>
      <h2 className="title-section text-foreground">{t("freeApi.tutorials.title")}</h2>
      {GROUPS.map(([group, items], g) => {
        const start = GROUPS.slice(0, g).reduce((n, [, list]) => n + list.length, 0);
        return (
          <details key={group} open={g === 0}>
            <summary className="cursor-pointer rounded-lg py-2 text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring">
              {t(`freeApi.tutorials.groups.${group}`)} <span className="tabular-nums text-muted-foreground">({items.length})</span>
            </summary>
            <ol className="mt-1 grid gap-2 sm:grid-cols-2">
              {items.map(([key, op], i) => (
                <li
                  key={key}
                  className="hover:border-strong flex min-h-[var(--control-md)] items-center gap-3 rounded-xl border border-border/70 bg-muted/20 px-3 py-2 transition-colors hover:bg-muted/40 coarse:min-h-[var(--touch-target)]"
                >
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium tabular-nums text-muted-foreground"
                    aria-hidden="true"
                  >
                    {start + i + 1}
                  </span>
                  <AppLink
                    className="min-w-0 flex-1 justify-between text-sm text-foreground hover:text-primary hover:underline"
                    href={`/free-api/playground?op=${op}`}
                  >
                    {t(`freeApi.tutorials.items.${key}`)}
                  </AppLink>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                </li>
              ))}
            </ol>
          </details>
        );
      })}
    </AppCard>
  );
}
