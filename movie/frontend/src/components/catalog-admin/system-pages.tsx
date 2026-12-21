"use client";

import { isAdministrator } from "@/lib/access";

import { PageSkeleton } from "@/components/shared/common/page-skeleton";

import { useEffect, useState } from "react";
import { Film, FolderOpen, Tags, Video } from "lucide-react";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { StatCard } from "@/components/custom";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
import { useI18n } from "@/context/i18n-provider";
import { apiGet, apiPost } from "@/utils/axios/api";
import type { ListFilter, PaginationResponse } from "@/lib/api-contract";
import { ProvidersPanel } from "./panels";

const cards = [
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
];

export function Dashboard() {
  const { t, formatNumber } = useI18n();
  const [counts, setCounts] = useState<Record<string, number>>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    Promise.allSettled(
      cards.map(async (card) => {
        const endpoint = "/api/v1/admin/" + card.api;
        const count =
          card.api === "providers"
            ? (
                await apiGet<readonly { id: number }[]>(
                  endpoint,
                  controller.signal,
                )
              ).length
            : (
                await apiPost<PaginationResponse<{ id: number }>, ListFilter>(
                  endpoint + "/all",
                  { pageNo: 1, pageSize: 1 },
                  controller.signal,
                )
              ).totalElements;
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

export function ProvidersPage() {
  const { currentUser } = useAuthState();
  return <ProvidersPanel admin={isAdministrator(currentUser)} />;
}
