"use client";

import { PageSkeleton } from "@/components/shared/common/page-skeleton";
import { useEffect, useState } from "react";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { skipToken } from "@reduxjs/toolkit/query";
import { DetailModal } from "@/components/shared/modal/detail-modal";
import { showToast } from "@/components/shared/common/show-toast";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
import { useI18n } from "@/context/i18n-provider";
import {
  fetchProvidersService,
  updateProviderService,
  testProviderService,
  useProvidersState,
  type Provider,
} from "@/features/providers";
import { getErrorMessage } from "@/lib/errors";
import { isAdministrator } from "@/lib/access";
import { useGetProviderByIdQuery } from "@/redux/features/resource-details-api";
import { ProviderCard } from "@/components/admin/provider-card";
import { ProviderEditModal } from "@/components/admin/provider-edit-modal";

export default function ProvidersPage() {
  const { currentUser } = useAuthState();
  const admin = isAdministrator(currentUser);
  const { t } = useI18n();
  const { items: providers, isLoading, testingId, error, dispatch } = useProvidersState();
  const [editing, setEditing] = useState<string>();
  const detail = useGetProviderByIdQuery(editing ?? skipToken, { refetchOnMountOrArgChange: true });
  const [search, setSearch] = useState("");
  useEffect(() => {
    void dispatch(fetchProvidersService());
  }, [dispatch]);

  async function test(provider: Provider) {
    try {
      const result = await dispatch(testProviderService(provider.id)).unwrap();
      const text = t(result.ok ? "providers.success" : "providers.failure", {
        name: provider.display_name,
        code: result.code,
      });
      if (result.ok) showToast.success(text);
      else showToast.error(text);
      await dispatch(fetchProvidersService());
    } catch (problem) {
      showToast.error(getErrorMessage(problem));
    }
  }
  if (isLoading && !providers.length) return <PageSkeleton />;

  const records = providers.filter((provider) =>
    provider.display_name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <section className="grid gap-4 px-2" aria-label={t("providers.title")}>
      <CardHeaderSection
        title={t("providers.title")}
        searchValue={search}
        searchPlaceholder={t("common.search")}
        onSearchChange={(event) => setSearch(event.target.value)}
      />
      <p className="text-sm text-muted-foreground">
        {t("providers.instructions")}
      </p>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {records.map(provider => (
          <ProviderCard key={provider.id} provider={provider} admin={admin}
            testing={testingId !== null} onOpen={() => setEditing(provider.id)}
            onTest={() => void test(provider)} />
        ))}
      </div>
      {!records.length && <p>{t("common.empty")}</p>}
      {editing && (detail.currentData ? (
        <ProviderEditModal key={editing} provider={detail.currentData} canEdit={admin}
          close={() => setEditing(undefined)}
          onSave={(providerData) =>
            dispatch(updateProviderService({ providerId: editing, providerData })).unwrap()
          }
          saved={() => setEditing(undefined)} />
      ) : (
        <DetailModal isOpen title={t("providers.provider")} onClose={() => setEditing(undefined)}>
          {t(detail.isError ? "errors.requestFailed" : "common.loading")}
        </DetailModal>
      ))}
    </section>
  );
}
