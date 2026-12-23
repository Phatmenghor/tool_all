"use client";

/* Free API: the 19 beginner tutorials; each points at a real endpoint in the playground. */
import Link from "next/link";
import { AppCard } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { panel } from "./ui";

/** [message key under freeApi.tutorials.items, playground operation id] */
const TUTORIALS: [string, string][] = [
  ["products", "get_api_v1_ecommerce_products_all"],
  ["productsPaged", "get_api_v1_ecommerce_products"],
  ["productsAll", "get_api_v1_ecommerce_products_all"],
  ["search", "get_api_v1_ecommerce_products"],
  ["createKey", "post_api_v1_api_keys"],
  ["createProduct", "post_api_v1_ecommerce_products"],
  ["updateProduct", "put_api_v1_ecommerce_products_id"],
  ["deleteProduct", "delete_api_v1_ecommerce_products_id"],
  ["register", "post_api_v1_auth_register"],
  ["login", "post_api_v1_auth_login"],
  ["createRoles", "post_api_v1_roles"],
  ["assignRoles", "patch_api_v1_users_id"],
  ["upload", "post_api_v1_files_upload"],
  ["cart", "post_api_v1_ecommerce_carts"],
  ["order", "post_api_v1_ecommerce_orders"],
  ["movie", "post_api_v1_movie_movies"],
  ["watchlist", "post_api_v1_movie_watchlists"],
  ["extend", "post_api_v1_api_keys_id_extend"],
  ["reset", "post_api_v1_sandbox_reset"],
];

/** Numbered list of tutorials. */
export default function Tutorials() {
  const { t } = useOptionalI18n();
  return (
    <AppCard className={panel}>
      <h2 className="text-xl font-semibold">{t("freeApi.tutorials.title")}</h2>
      <ol className="list-decimal space-y-1 pl-5">
        {TUTORIALS.map(([key, op], i) => (
          <li key={i}>
            <Link className="underline" href={`/free-api/playground?op=${op}`}>
              {t(`freeApi.tutorials.items.${key}`)}
            </Link>
          </li>
        ))}
      </ol>
    </AppCard>
  );
}
