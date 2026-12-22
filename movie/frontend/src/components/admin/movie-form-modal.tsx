"use client";

import {
  movieSchema,
  type Movie,
  type ProviderCode,
  createAdminMovie,
  updateAdminMovie,
  previewAdminVideo,
  uploadAdminVideo,
} from "@/features/movies";
import { useState, type BaseSyntheticEvent } from "react";
import { EntityFormModal } from "@/components/shared/modal/entity-form-modal";
import { AppButton, AppInput, AppSelect } from "@/components/custom";
import { Label } from "@/components/ui/label";
import { showToast } from "@/components/shared/common/show-toast";
import { useI18n } from "@/context/i18n-provider";
import {
  classificationFields,
  classificationKeys,
  type ClassificationOptions,
} from "@/features/shared/classification";
import { classificationText, movieClassifications } from "@/lib/localized-catalog";
import { AppImage } from "@/components/custom/app-image";
import { upload } from "@/lib/media-client";
import { getErrorMessage } from "@/lib/errors";

/** Creates or edits a movie and its media details. */
export function MovieFormModal({
  row,
  classifications,
  entity,
  onClose,
  onSaved,
}: {
  row?: Movie;
  classifications: ClassificationOptions;
  entity: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, locale } = useI18n();
  const [title, setTitle] = useState(row?.title ?? "");
  const [provider, setProvider] = useState<ProviderCode>(row?.provider ?? "DAILYMOTION");
  const [url, setUrl] = useState(row?.video_url ?? "");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(String(row?.duration_seconds ?? ""));
  const [image, setImage] = useState(row?.thumbnail_url ?? "");
  const [uploadProgress, setUploadProgress] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (problem) {
      setError(getErrorMessage(problem));
    } finally {
      setUploadProgress(undefined);
      setBusy(false);
    }
  }

  async function preview() {
    const input = { provider, url, check: true };
    setPreviewUrl(null);
    const result = await previewAdminVideo(input);
    if (result.verified === false) setError(t("player.unavailable"));
    else setPreviewUrl(result.embed_url);
    if (result.duration_seconds != null) setDuration(String(result.duration_seconds));
    if (result.thumbnail_url) setImage(result.thumbnail_url);
    setDirty(true);
  }

  async function uploadVideo(file: File) {
    const fields = new FormData();
    fields.set("provider", provider);
    fields.set("title", title);
    fields.set("file", file);
    const result = await uploadAdminVideo(fields);
    setPreviewUrl(null);
    setUrl(result.url);
    setDirty(true);
  }

  async function save(event?: BaseSyntheticEvent) {
    event?.preventDefault();
    if (!event || busy) return;
    if (!event.currentTarget.reportValidity()) {
      setError(t("validation.correctFields"));
      return;
    }
    const fields = new FormData(event.currentTarget);
    const id = (key: string) => {
      const value = fields.get(key);
      return typeof value === "string" && value !== "none" ? value : null;
    };
    const result = movieSchema.safeParse({
      title, rating: Number(fields.get("rating")), provider: url.trim() ? provider : null,
      video_url: url.trim() || null, thumbnail_url: image || null,
      duration_seconds: duration ? Number(duration) : null,
      category_id: id("category_id"), movie_type_id: id("movie_type_id"), group_id: id("group_id"),
    });
    if (!result.success) {
      setError(t("validation.correctFields"));
      return;
    }
    await run(async () => {
      if (row) await updateAdminMovie(row.id, result.data);
      else await createAdminMovie(result.data);
      showToast.success(t("notifications.saved"));
      onSaved();
    });
  }

  const names = row && movieClassifications(row, locale);
  return (
    <EntityFormModal
      isOpen
      onClose={onClose}
      isCreate={!row}
      entityName={entity}
      isSubmitting={busy}
      isDirty={dirty}
      error={error}
      onSubmit={save}
    >
      <fieldset
        disabled={busy}
        onChange={() => setDirty(true)}
        className="grid gap-4 sm:grid-cols-2"
      >
        <Label className="grid gap-2">
          {t("movies.fieldTitle")}
          <AppInput
            value={title}
            onChange={e => setTitle(e.target.value)}
            required
            maxLength={200}
          />
        </Label>
        <Label className="grid gap-2">
          {t("movies.rating")}
          <AppInput
            name="rating"
            type="number"
            min={0}
            max={10}
            step={0.1}
            defaultValue={row?.rating ?? 0}
            required
          />
        </Label>
        <Label className="grid gap-2">
          {t("providers.provider")}
          <AppSelect
            value={provider}
            onValueChange={value => {
              setPreviewUrl(null);
              setProvider(value as ProviderCode);
              setDirty(true);
            }}
            options={["DAILYMOTION", "PEERTUBE", "RUMBLE"].map(value => ({ value, label: value }))}
          />
        </Label>
        <Label className="grid gap-2">
          {t("player.url")}
          <AppInput
            value={url}
            onChange={e => {
              setPreviewUrl(null);
              setUrl(e.target.value);
            }}
            maxLength={2048}
            type="url"
          />
        </Label>
        <AppButton
          type="button"
          variant="outline"
          disabled={!url.trim() || busy}
          onClick={() => void run(preview)}
        >
          {t("movies.previewVideo")}
        </AppButton>
        <Label className="grid gap-2">
          {t("movies.uploadVideo")}
          <AppInput
            type="file"
            accept="video/*"
            disabled={!title.trim()}
            onChange={e => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void run(() => uploadVideo(file));
            }}
          />
        </Label>
        {previewUrl && (
          <iframe
            className="aspect-video w-full rounded-lg sm:col-span-2"
            src={previewUrl}
            title={t("movies.previewVideo")}
            sandbox="allow-scripts allow-same-origin allow-presentation"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        )}
        <Label className="grid gap-2">
          {t("movies.durationSeconds")}
          <AppInput
            type="number"
            min={0}
            step={1}
            value={duration}
            onChange={e => setDuration(e.target.value)}
          />
        </Label>
        <Label className="grid gap-2">
          {t("media.thumbnail")}
          <AppInput value={image} maxLength={255} onChange={e => setImage(e.target.value)} />
        </Label>
        <Label className="grid gap-2">
          {t("media.image")}
          <AppInput
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={e => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void run(async () => {
                setImage(await upload(file, setUploadProgress));
                setDirty(true);
              });
            }}
          />
        </Label>
        {uploadProgress !== undefined && <progress value={uploadProgress} max={100} aria-label={t("media.uploading")} />}
        {image && <AppImage
          src={image}
          alt={t("media.thumbnail")}
          size="sm"
          className="max-h-24 object-contain"
        />}
        {classificationKeys.map(key => {
          const { id, labels } = classificationFields[key];
          const current = row?.[id];
          const options = classifications[key].map(item => ({ value: item.id, label: classificationText(item, locale) }));
          if (current && !options.some(option => option.value === current)) {
            options.push({ value: current, label: names?.[key] || current });
          }
          return (
            <Label className="grid gap-2" key={id}>
              {t(labels + ".entity")}
              <AppSelect
                name={id}
                defaultValue={current ?? "none"}
                onValueChange={() => setDirty(true)}
                options={[{ value: "none", label: t("common.none") }, ...options]}
              />
            </Label>
          );
        })}
      </fieldset>
    </EntityFormModal>
  );
}
