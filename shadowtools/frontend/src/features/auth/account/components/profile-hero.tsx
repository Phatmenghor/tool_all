/* ProfileHero: cover photo + overlapping avatar + name, with photo upload. Shared by the customer profile
 * (account layout) and the admin profile page. */
"use client";

import { useRef } from "react";
import { Camera, Loader2 } from "lucide-react";
import { useOptionalI18n } from "@/context/i18n-provider";
import { AppImage } from "@/components/custom/app-image";
import { AppButton } from "@/components/custom/app-button";
import { AppFileInput } from "@/components/custom/app-file-input";
import { AppIconButton } from "@/components/custom/app-icon-button";
import { ActivityProgress } from "@/components/tools/activity-progress";
import { ProfileAvatar } from "@/components/profile/profile-parts";
import { useProfileImages } from "@/features/auth/account/hooks/use-profile-images";
import { useAuthState } from "@/features/auth/store/state/auth-state";
import { cn } from "@/lib/utils";

/** Deterministic gradient from the name, shown until a cover photo is uploaded. */
function coverFallback(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) % 360;
  return { background: `linear-gradient(120deg, hsl(${h} 80% 55%), hsl(${(h + 60) % 360} 80% 50%) 55%, hsl(${(h + 130) % 360} 75% 45%))` };
}

/** Cover photo, avatar and name header of a profile. */
export function ProfileHero({ rounded = "bottom", className }: { rounded?: "bottom" | "all"; className?: string }) {
  const { t } = useOptionalI18n();
  const { currentUser } = useAuthState();
  const { busy, progress, change } = useProfileImages();
  const coverInput = useRef<HTMLInputElement>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  if (!currentUser) return null;

  const name = currentUser.fullName;
  const handle = currentUser.email ? `@${currentUser.email.split("@")[0]}` : "";

  return (
    <div className={className}>
      {/* cover photo */}
      <div
        className={cn("relative h-40 w-full overflow-hidden bg-muted sm:h-72", rounded === "all" ? "rounded-3xl" : "sm:rounded-b-3xl")}
        style={currentUser.coverUrl ? undefined : coverFallback(name || "user")}
      >
        <AppImage
          src={currentUser.coverUrl}
          alt={t("profile.coverAlt")}
          responsive
          sizes="(min-width: 1024px) 1024px, 100vw"
          className={cn("h-full w-full", !currentUser.coverUrl && "hidden")}
        />
        <AppButton
          bare
          onClick={() => coverInput.current?.click()}
          disabled={busy === "coverUrl"}
          className="absolute bottom-3 right-3 z-10 flex items-center gap-2 rounded-xl bg-background px-3 py-2 text-sm font-semibold shadow-lg ring-1 ring-border hover:bg-muted"
        >
          {busy === "coverUrl" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
          <span className="hidden sm:inline">
            {busy === "coverUrl" ? `${progress}%` : currentUser.coverUrl ? t("profile.editCover") : t("profile.addCover")}
          </span>
        </AppButton>
        <AppFileInput ref={coverInput} accept="image/*" hidden onFiles={([f]) => change("coverUrl", f)} />
      </div>

      {/* avatar + name */}
      <header className="-mt-12 flex flex-col items-center gap-3 px-4 text-center sm:-mt-16 sm:flex-row sm:items-end sm:gap-5 sm:text-left">
        <div className="relative shrink-0">
          <ProfileAvatar
            name={name}
            src={currentUser.avatarUrl}
            size="md"
            className="h-28 w-28 ring-4 ring-background sm:h-40 sm:w-40 [&_span]:text-4xl sm:[&_span]:text-6xl"
          />
          <AppIconButton
            bare
            label={t("profile.changePhoto")}
            onClick={() => avatarInput.current?.click()}
            disabled={busy === "avatarUrl"}
            className="absolute bottom-1 right-1 flex h-9 w-9 items-center justify-center rounded-full bg-muted shadow-md ring-2 ring-background hover:bg-accent"
          >
            {busy === "avatarUrl" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
          </AppIconButton>
          <AppFileInput ref={avatarInput} accept="image/*" hidden onFiles={([f]) => change("avatarUrl", f)} />
        </div>
        <div className="min-w-0 pb-2">
          <h1 className="truncate text-3xl font-bold tracking-tight">{name}</h1>
          <p className="truncate text-sm text-muted-foreground">
            {handle}
            {currentUser.roleName && ` · ${currentUser.roleName}`}
          </p>
        </div>
      </header>
      {busy && progress > 0 && (
        <div className="mt-3 px-4 sm:px-0">
          <ActivityProgress label={busy === "avatarUrl" ? t("profile.uploadingAvatar") : t("profile.uploadingCover")} percent={progress} />
        </div>
      )}
    </div>
  );
}
