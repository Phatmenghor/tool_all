"use client";

import { canAccessAdmin } from "@/lib/access";
import { useState, type BaseSyntheticEvent } from "react";
import { classificationSchema, type Classification } from "@/features/shared/classification";
import { EntityFormModal } from "@/components/shared/modal/entity-form-modal";
import { AppButton, AppInput, AppProgress, AppSelect, AppTextarea } from "@/components/custom";
import { Label } from "@/components/ui/label";
import { showToast } from "@/components/shared/common/show-toast";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
import { useI18n } from "@/context/i18n-provider";
import { type Category, createAdminCategory, updateAdminCategory } from "@/features/categories";
import { AppImage } from "@/components/custom/app-image";
import { upload } from "@/lib/media-client";
import { createAdminMovieType, updateAdminMovieType } from "@/features/movie-types";
import { createAdminGroup, updateAdminGroup } from "@/features/groups";
import { getErrorMessage } from "@/lib/errors";

const fieldClass = "grid gap-2 text-sm font-medium";
/** Creates or edits a catalog classification. */
export function ClassificationFormModal({
  row: classification,
  kind,
  entity,
  onClose,
  onSaved,
}: {
  row?: Classification;
  kind: "categories" | "groups" | "movie-types";
  entity: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const { currentUser } = useAuthState();
  const canUpload = canAccessAdmin(currentUser);
  const category = kind === "categories" ? (classification as Category | undefined) : undefined;
  const [language, setLanguage] = useState<"en" | "km">("en");
  const [image, setImage] = useState(category?.image_url ?? null);
  const [progress, setProgress] = useState<number>();
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const uploading = progress !== undefined;

  const label = (key: string, input: React.ReactNode) => (
    <Label className={fieldClass}>
      {t(key)}
      {input}
    </Label>
  );
  const categoryImage = (
    <div className="grid gap-2">
      {canUpload &&
        label(
          "media.image",
          <AppInput
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={async (event) => {
              const chosen = event.target.files?.[0];
              event.target.value = "";
              if (!chosen) return;
              setProgress(0);
              setError("");
              try {
                const path = await upload(chosen, setProgress);
                setImage(path);
                setDirty(true);
              } catch (problem) {
                setError(getErrorMessage(problem));
              } finally {
                setProgress(undefined);
              }
            }}
          />,
        )}
      {progress !== undefined && (
        <AppProgress
          value={progress}
          aria-label={t("media.uploading")}
        />
      )}
      {image && (
        <div className="flex items-center gap-3">
          <AppImage
            src={image}
            alt={t("media.image")}
            size="sm"
            objectFit="contain"
            className="max-h-24 max-w-40 rounded-md"
          />
          <AppButton
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setImage(null);
              setDirty(true);
            }}
          >
            {t("common.remove")}
          </AppButton>
        </div>
      )}
    </div>
  );

  async function save(event?: BaseSyntheticEvent) {
    event?.preventDefault();
    if (saving || uploading || !event) return;
    const form = new FormData(event.currentTarget);
    const string = (key: string) => String(form.get(key) ?? "");
    const result = classificationSchema.safeParse({
      name: string("name"),
      name_km: string("name_km"),
      description: string("description"),
      sort_order: Number(string("sort_order")),
      status: string("status"),
      image_url: kind === "categories" ? (image ?? "") : undefined,
    });
    if (!result.success) {
      setLanguage("en");
      setError(
        t("validation.correctFields") +
          " " +
          (result.error.issues[0]?.code === "too_small" &&
          result.error.issues[0].minimum === 1
            ? t("validation.nameRequired")
            : ""),
      );
      return;
    }
    setSaving(true);
    setError("");
    try {
      const { create, update } = {
        categories: { create: createAdminCategory, update: updateAdminCategory },
        "movie-types": { create: createAdminMovieType, update: updateAdminMovieType },
        groups: { create: createAdminGroup, update: updateAdminGroup },
      }[kind];
      if (classification) await update(classification.id, result.data);
      else await create(result.data);
      showToast.success(t("notifications.saved"));
      onSaved();
    } catch (problem) {
      setError(getErrorMessage(problem));
    } finally {
      setSaving(false);
    }
  }

  return (
    <EntityFormModal
      isOpen
      onClose={onClose}
      isCreate={!classification}
      entityName={entity}
      isSubmitting={saving || uploading}
      isDirty={dirty}
      error={error}
      onSubmit={save}
    >
      <fieldset
        disabled={saving || uploading}
        className="grid gap-4"
        onChange={() => setDirty(true)}
      >
        <div
          className="flex gap-2"
          role="group"
          aria-label={t("common.contentLanguage")}
        >
          <AppButton
            type="button"
            size="sm"
            variant={language === "en" ? "default" : "outline"}
            aria-pressed={language === "en"}
            onClick={() => setLanguage("en")}
          >
            English
          </AppButton>
          <AppButton
            type="button"
            size="sm"
            variant={language === "km" ? "default" : "outline"}
            aria-pressed={language === "km"}
            onClick={() => setLanguage("km")}
          >
            ខ្មែរ
          </AppButton>
        </div>
        <div hidden={language !== "en"}>
          {label(
            "classification.nameEn",
            <AppInput
              name="name"
              maxLength={120}
              required
              defaultValue={classification?.name}
            />,
          )}
        </div>
        <div hidden={language !== "km"} lang="km">
          {label(
            "classification.nameKm",
            <AppInput
              name="name_km"
              maxLength={120}
              defaultValue={classification?.name_km ?? ""}
            />,
          )}
        </div>
        {label(
          "common.description",
          <AppTextarea
            name="description"
            maxLength={500}
            defaultValue={classification?.description ?? ""}
          />,
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {label(
            "classification.sortOrder",
            <AppInput
              name="sort_order"
              type="number"
              defaultValue={classification?.sort_order ?? 0}
            />,
          )}
          <div className={fieldClass}>
            <Label htmlFor="classification-status">{t("common.status")}</Label>
            <AppSelect
              id="classification-status"
              name="status"
              defaultValue={classification?.status ?? "ACTIVE"}
              onValueChange={() => setDirty(true)}
              options={[
                { value: "ACTIVE", label: t("common.active") },
                { value: "INACTIVE", label: t("common.inactive") },
              ]}
            />
          </div>
        </div>
        {kind === "categories" && categoryImage}
      </fieldset>
    </EntityFormModal>
  );
}
