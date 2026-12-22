"use client";

import { PageSkeleton } from "@/components/shared/common/page-skeleton";
import { useEffect, useState } from "react";
import { Film, FolderOpen, Tags, Video, MessageSquare } from "lucide-react";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { useI18n } from "@/context/i18n-provider";
import { fetchAdminComments } from "@/features/comments";
import { fetchAdminMovies } from "@/features/movies";
import { fetchAdminCategories } from "@/features/categories";
import { fetchAdminMovieTypes } from "@/features/movie-types";
import { fetchAdminGroups } from "@/features/groups";
import { fetchAdminProviders } from "@/features/providers";
import { StatCard } from "@/components/custom";

const cards = [
  { href: "/admin/comments", key: "comments.title", icon: MessageSquare, api: "comments" },
  {
    href: "/admin/movies",
    key: "movies.title",
    icon: Film,
    api: "movies",
  },
  {
    href: "/admin/categories",
    key: "categories.title",
    icon: Tags,
    api: "categories",
  },
  {
    href: "/admin/movie-types",
    key: "movieTypes.title",
    icon: Film,
    api: "movie-types",
  },
  {
    href: "/admin/groups",
    key: "groups.title",
    icon: FolderOpen,
    api: "groups",
  },
  {
    href: "/admin/providers",
    key: "providers.title",
    icon: Video,
    api: "providers",
  },
] as const;

export default function Dashboard() {
  const { t, formatNumber } = useI18n();
  const [counts, setCounts] = useState<Record<string, number>>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    Promise.allSettled(
      cards.map(async (card) => {
        const count = card.api === "providers"
          ? (await fetchAdminProviders(controller.signal)).length
          : (await {
              movies: fetchAdminMovies,
              comments: fetchAdminComments,
              categories: fetchAdminCategories,
              "movie-types": fetchAdminMovieTypes,
              groups: fetchAdminGroups,
            }[card.api]({ pageNo: 1, pageSize: 1 }, controller.signal)).totalElements;
        return [card.api, count] as const;
      }),
    ).then((results) => {
      if (controller.signal.aborted) return;
      setCounts(
        Object.fromEntries(
          results.flatMap((result) =>
            result.status === "fulfilled" ? [result.value] : [],
          ),
        ),
      );
      setError(results.some((result) => result.status === "rejected"));
    });
    return () => controller.abort();
  }, []);

  if (!counts) return <PageSkeleton />;

  return (
    <div className="grid gap-4 px-2">
      <CardHeaderSection title={t("dashboard.title")} />
      {error && (
        <p role="alert" className="text-destructive">
          {t("errors.requestFailed")}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => (
          <StatCard
            key={card.api}
            icon={card.icon}
            href={card.href}
            label={t(card.key)}
            value={
              counts[card.api] === undefined
                ? "—"
                : formatNumber(counts[card.api])
            }
          />
        ))}
      </div>
    </div>
  );
}
