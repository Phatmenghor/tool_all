import { getT } from "@/i18n/server";
import { localizedMetadata } from "@/i18n/metadata";
import { classificationText } from "@/lib/localized-catalog";
import Link from "next/link";
import { AppButton } from "@/components/custom/app-button";
import { BrowseFilters } from "@/components/browse-filters";
import {
  CATALOG_SEARCH_MAX_LENGTH,
  classificationFields,
  classificationKeys,
  getClassifications,
  post,
  type Category,
  type Group,
  type Movie,
  type MovieType,
} from "@/catalog";
import { MovieGrid } from "@/components/movie-ui";
import type { PaginationResponse } from "@/lib/api-contract";

export const generateMetadata = () =>
  localizedMetadata("/movies", "home.browse");
export default async function Browse({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { t, locale } = await getT();
  const search = await searchParams;
  const params = new URLSearchParams();
  if (typeof search.q === "string") params.set("q", search.q.slice(0, CATALOG_SEARCH_MAX_LENGTH));
  for (const key of classificationKeys) {
    const value = search[key];
    if (typeof value === "string" && /^\d{1,15}$/.test(value) && Number(value) > 0)
      params.set(key, value);
  }
  if (
    typeof search.sort === "string" &&
    ["latest", "rating"].includes(search.sort)
  )
    params.set("sort", search.sort);
  const page =
    typeof search.page === "string" && /^\d{1,5}$/.test(search.page)
      ? Number(search.page)
      : 0;
  params.set("page", String(page));
  const filters = Object.fromEntries(
    classificationKeys.flatMap((key) => {
      const value = params.get(key);
      return value ? [[classificationFields[key].adminFilter, Number(value)]] : [];
    }),
  );
  const [moviePage, categories, movieTypes, groups] = await Promise.all([
    post<PaginationResponse<Movie>>("/movies/all", {
      ...filters,
      search: params.get("q") ?? "",
      pageNo: page + 1,
    }),
    getClassifications<Category>("categories"),
    getClassifications<MovieType>("movie-types"),
    getClassifications<Group>("groups"),
  ]);
  const classifications = { categories, "movie-types": movieTypes, groups };
  const hasNext = moviePage.hasNext && page < 99999;
  const pageLink = (value: number) =>
    "/movies?" +
    new URLSearchParams({ ...Object.fromEntries(params), page: String(value) });
  return (
    <>
      <h1>{t("home.browse")}</h1>
      {params.get("q") && (
        <p className="browse-query">
          {t("search.resultsFor", { query: params.get("q") ?? "" })}
        </p>
      )}
      <BrowseFilters
        query={params.get("q") ?? ""}
        sort={params.get("sort") ?? "latest"}
        classifications={classificationKeys.map((key) => ({
          key,
          value: params.get(key) ?? "all",
          options: classifications[classificationFields[key].endpoint].map((item) => ({
            value: String(item.id),
            label: classificationText(item, locale),
          })),
        }))}
      />
      <MovieGrid movies={moviePage.content} />
      {(page > 0 || hasNext) && (
        <nav className="actions pagination" aria-label={t("pagination.pages")}>
          {page > 0 && (
            <AppButton asChild variant="outline">
              <Link href={pageLink(page - 1)}>{t("pagination.previous")}</Link>
            </AppButton>
          )}
          {hasNext && (
            <AppButton asChild variant="outline">
              <Link href={pageLink(page + 1)}>{t("pagination.next")}</Link>
            </AppButton>
          )}
        </nav>
      )}
    </>
  );
}
