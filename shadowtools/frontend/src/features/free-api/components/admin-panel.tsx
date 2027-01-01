"use client";

/* Free API admin page: the platform-wide settings (modules and limits) in the shared admin table, edited one at a time. */
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Edit, List, Play } from "lucide-react";
import { ActionButton } from "@/components/button/action-button";
import { AppButton, AppCheckboxField, AppInput } from "@/components/custom";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { CustomSelect } from "@/components/shared/common/custom-select";
import { DataTableWithPagination, type TableColumn } from "@/components/shared/common/data-table";
import { showToast } from "@/components/shared/common/show-toast";
import { EntityFormModal } from "@/components/shared/modal/entity-form-modal";
import { ROUTES } from "@/constants/app-routes/routes";
import { useOptionalI18n } from "@/context/i18n-provider";
import { getErrorMessage } from "@/lib/errors";
import { useAppDispatch } from "@/redux/store";
import { FreeApiPolicy, fetchFreeApiPolicyService, saveFreeApiPolicyService } from "../store/thunks/free-api-thunks";
import { DEFAULT_OPERATION, freeApiLabel } from "./ui";

/** Upper limits the server enforces (the others share the common one). */
const MAXIMUM: Record<string, number> = { max_days: 90 };
const DEFAULT_MAXIMUM = 1_000_000;
/** The call the preview opens on for an API module; other settings open on the overview. */
const PREVIEW_OPERATION: Record<string, string> = { ecommerce: DEFAULT_OPERATION, movie: "get_api_v1_movie_movies" };

interface Row {
  key: string;
  name: string;
  type: string;
  value: number | boolean;
}

/** The settings list with search, type filter and an edit dialog. */
export default function AdminPanel() {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const [policy, setPolicy] = useState<FreeApiPolicy>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [type, setType] = useState("ALL");
  const [editing, setEditing] = useState<Row | null>(null);
  const [draft, setDraft] = useState<string | boolean>("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  /** The admin's copy of the public page, before going public. */
  const openPreview = (operation?: string) => {
    const slug = operation === PREVIEW_OPERATION.movie ? "free-movie-api" : "free-api";
    router.push(ROUTES.DASHBOARD.TOOL_PREVIEW(slug) + (operation ? `?tab=playground&op=${operation}` : ""));
  };

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    dispatch(fetchFreeApiPolicyService())
      .unwrap()
      .then(setPolicy)
      .catch((e: string) => setError(`${freeApiLabel(t, "policyLoadError")} ${e}`))
      .finally(() => setLoading(false));
  }, [dispatch, t]);
  useEffect(load, [load]);

  const label = (key: string) => {
    const path = `freeApi.admin.keys.${key}`;
    const text = t(path);
    return text === path ? key.replaceAll("_", " ") : text;
  };
  const rows: Row[] = Object.entries(policy)
    .map(([key, value]) => ({
      name: label(key),
      type: t(typeof value === "boolean" ? "freeApi.admin.module" : "freeApi.admin.limit"),
      value,
      key,
    }))
    .filter((r) => type === "ALL" || (typeof r.value === "boolean") === (type === "MODULE"))
    .filter((r) => `${r.name} ${r.key}`.toLowerCase().includes(search.trim().toLowerCase()));

  const openEdit = (row: Row) => {
    setEditing(row);
    setDraft(typeof row.value === "boolean" ? row.value : String(row.value));
    setFormError(null);
  };

  const maximum = editing ? (MAXIMUM[editing.key] ?? DEFAULT_MAXIMUM) : DEFAULT_MAXIMUM;

  /** The server takes every setting at once and returns them all, so the table is updated without another read. */
  async function save(e?: React.BaseSyntheticEvent) {
    e?.preventDefault();
    if (!editing) return;
    const value = typeof draft === "boolean" ? draft : Number(draft);
    if (typeof value === "number" && !(Number.isInteger(value) && value >= 1 && value <= maximum))
      return setFormError(t("freeApi.admin.range", { max: maximum }));
    setSaving(true);
    try {
      setPolicy(await dispatch(saveFreeApiPolicyService({ ...policy, [editing.key]: value })).unwrap());
      setEditing(null);
      showToast.success(t("freeApi.common.saved"));
    } catch (failure) {
      setFormError(getErrorMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  const columns: TableColumn<Row>[] = [
    { key: "name", label: t("freeApi.admin.setting"), render: (r) => <span className="text-sm font-medium">{r.name}</span> },
    {
      key: "type",
      label: t("freeApi.admin.typeLabel"),
      render: (r) => <span className="text-sm text-muted-foreground">{r.type}</span>,
    },
    {
      key: "value",
      label: t("freeApi.admin.value"),
      render: (r) => (
        <span className="text-sm tabular-nums">
          {typeof r.value === "boolean" ? t(r.value ? "freeApi.admin.on" : "freeApi.admin.off") : r.value}
        </span>
      ),
    },
    {
      key: "actions",
      label: t("admin.common.actions"),
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <ActionButton icon={<Edit className="h-4 w-4" />} tooltip={t("freeApi.admin.edit")} onClick={() => openEdit(r)} />
          <ActionButton
            icon={<Play className="h-4 w-4" />}
            tooltip={t("freeApi.admin.preview")}
            onClick={() => openPreview(PREVIEW_OPERATION[r.key])}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        title={t("freeApi.admin.title")}
        searchValue={search}
        searchPlaceholder={t("freeApi.admin.search")}
        onSearchChange={(e) => setSearch(e.target.value)}
        buttonText={t("freeApi.admin.listing")}
        buttonHref="/admin/tools/free-api/edit"
        buttonIcon={<List className="h-3 w-3" />}
        customAddNewButton={
          <AppButton variant="outline" className="h-10 gap-2" leftIcon={<Play />} onClick={() => openPreview()}>
            {t("freeApi.admin.preview")}
          </AppButton>
        }
        activeFilterCount={type === "ALL" ? 0 : 1}
        onClearFilters={() => setType("ALL")}
        customSelect={
          <CustomSelect
            label={t("freeApi.admin.typeLabel")}
            value={type}
            onValueChange={setType}
            options={[
              { value: "ALL", label: t("freeApi.admin.typeAll") },
              { value: "MODULE", label: t("freeApi.admin.module") },
              { value: "LIMIT", label: t("freeApi.admin.limit") },
            ]}
          />
        }
      />
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
          {error}
          <AppButton variant="outline" size="sm" onClick={load}>
            {t("common.retry")}
          </AppButton>
        </div>
      )}
      <DataTableWithPagination
        tableTitle={t("freeApi.admin.title")}
        totalElements={rows.length}
        data={rows}
        columns={columns}
        loading={loading}
        detailHide={["key"]}
        onEditRow={openEdit}
        emptyMessage={t("freeApi.admin.empty")}
        getRowKey={(r) => r.key}
        currentPage={1}
        totalPages={1}
        onPageChange={() => {}}
        showPagination={false}
      />
      <EntityFormModal
        isOpen={!!editing}
        onClose={() => setEditing(null)}
        isCreate={false}
        entityName={editing?.name ?? ""}
        isSubmitting={saving}
        isDirty={!!editing && String(draft) !== String(editing.value)}
        error={formError}
        onSubmit={save}
        title={t("freeApi.admin.edit")}
        description={editing?.name}
        submitLabel={t("freeApi.common.save")}
        size="md"
      >
        {typeof draft === "boolean" ? (
          <AppCheckboxField label={editing?.name ?? ""} checked={draft} onChange={setDraft} />
        ) : (
          <label className="block space-y-1 text-sm">
            {editing?.name}
            <AppInput type="number" min={1} max={maximum} value={draft} onChange={(e) => setDraft(e.target.value)} />
          </label>
        )}
      </EntityFormModal>
    </div>
  );
}
