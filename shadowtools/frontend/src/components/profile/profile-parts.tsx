/* Building blocks shared by AdminProfile and PublicProfile (Facebook-style account menu). */
"use client";

import { useState } from "react";
import { Check, ChevronDown, Globe, LogOut, Monitor, Moon, Sun } from "lucide-react";
import { AppAvatar, AppAvatarFallback, AppAvatarImage } from "@/components/custom/app-avatar";
import { useOptionalI18n } from "@/context/i18n-provider";
import { ConfirmModal } from "@/components/shared/modal/confirm-modal";
import { AppDropdownMenuItem } from "@/components/custom/app-dropdown-menu";
import { useTheme, type ThemeMode } from "@/context/theme-provider";
import { getInitials } from "@/lib/access";
import { mediaUrl, type ImageSize } from "@/lib/media";
import { LOCALES, type Locale } from "@/i18n";
import { cn } from "@/lib/utils";

/** Round avatar with initials fallback. */
export function ProfileAvatar({
  name,
  src,
  className,
  size = "sm",
}: {
  name?: string | null;
  src?: string | null;
  className?: string;
  size?: ImageSize;
}) {
  return (
    <AppAvatar className={cn("h-9 w-9 ring-2 ring-primary/20", className)}>
      {src ? <AppAvatarImage src={mediaUrl(src, size)} alt={name ?? ""} /> : null}
      <AppAvatarFallback className="bg-primary/10 text-sm font-medium text-primary">{getInitials(name)}</AppAvatarFallback>
    </AppAvatar>
  );
}

/** Comfortable row (46px) of the public profile menu. */
export const MENU_ROW = "min-h-[2.875rem] gap-3 rounded-menu-item px-3 py-2 text-sm font-medium [&>svg]:size-[1.125rem]";

/** Who is signed in: avatar, name, role and email (long values are cut, the full text is the tooltip). */
export function AccountSummary({
  name,
  email,
  src,
  roleName,
}: {
  name: string;
  email?: string;
  src?: string | null;
  roleName?: string | null;
}) {
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <ProfileAvatar name={name} src={src} className="h-11 w-11 shrink-0 ring-0" />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-foreground" title={name}>
          {name}
        </p>
        {roleName && <p className="truncate text-xs font-medium text-primary">{roleName}</p>}
        {email && (
          <p className="truncate text-xs text-muted-foreground" title={email}>
            {email}
          </p>
        )}
      </div>
    </div>
  );
}

/* Each language is named in itself, whatever the current one is. */
const LANGUAGE_NAMES: Record<Locale, string> = { en: "English", kh: "ខ្មែរ" };

/** Menu row showing the current language; it opens the choices in place. */
export function LanguageRows() {
  const { locale, setLocale, t } = useOptionalI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <AppDropdownMenuItem
        aria-expanded={open}
        onSelect={(e) => {
          e.preventDefault();
          setOpen((v) => !v);
        }}
        className={MENU_ROW}
      >
        <Globe aria-hidden="true" />
        <span className="flex-1">{t("language.label")}</span>
        <span className="text-muted-foreground">{LANGUAGE_NAMES[locale]}</span>
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden="true" />
      </AppDropdownMenuItem>
      {open &&
        LOCALES.map((l) => (
          <AppDropdownMenuItem
            key={l}
            role="menuitemradio"
            aria-checked={locale === l}
            onSelect={(e) => {
              e.preventDefault();
              setLocale(l);
            }}
            className={cn(MENU_ROW, "pl-[2.875rem]")}
          >
            <span className="flex-1">{LANGUAGE_NAMES[l]}</span>
            {locale === l && <Check className="text-primary" aria-hidden="true" />}
          </AppDropdownMenuItem>
        ))}
    </>
  );
}

const THEMES: { value: ThemeMode; icon: typeof Sun; labelKey: string }[] = [
  { value: "light", icon: Sun, labelKey: "theme.light" },
  { value: "dark", icon: Moon, labelKey: "theme.dark" },
  { value: "system", icon: Monitor, labelKey: "theme.system" },
];

/** Segmented Light / Dark / System control. The segments are menu items, so arrow keys reach them. */
export function ThemeSegment() {
  const { theme, setTheme } = useTheme();
  const { t } = useOptionalI18n();
  return (
    <div className="px-3 py-2">
      <p className="mb-1.5 text-xs font-medium text-muted-foreground">{t("profile.appearance")}</p>
      <div role="group" aria-label={t("profile.appearance")} className="flex rounded-xl bg-muted p-1">
        {THEMES.map(({ value, icon: Icon, labelKey }) => (
          <AppDropdownMenuItem
            key={value}
            role="menuitemradio"
            aria-checked={theme === value}
            onSelect={(e) => {
              e.preventDefault();
              setTheme(value);
            }}
            className={cn(
              "min-h-10 min-w-0 flex-1 flex-col justify-center gap-1 rounded-lg px-1 py-1.5 text-xs font-medium coarse:min-h-[var(--touch-target)]",
              theme === value ? "bg-card text-foreground shadow-sm focus:bg-card" : "text-muted-foreground",
            )}
          >
            <Icon aria-hidden="true" />
            <span className="max-w-full truncate">{t(labelKey)}</span>
          </AppDropdownMenuItem>
        ))}
      </div>
    </div>
  );
}

/** Confirmation dialog before signing out. */
export function LogoutConfirm({
  open,
  onOpenChange,
  onConfirm,
  description,
  confirmLabel,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onConfirm: () => void;
  description: string;
  confirmLabel?: string;
}) {
  const { t } = useOptionalI18n();
  return (
    <ConfirmModal
      isOpen={open}
      onClose={() => onOpenChange(false)}
      onConfirm={() => {
        onConfirm();
        onOpenChange(false);
      }}
      title={t("profile.signOutTitle")}
      description={description}
      variant="warning"
      destructive
      confirmLabel={confirmLabel ?? t("profile.signOutTitle")}
      cancelLabel={t("profile.staySignedIn")}
      confirmIcon={<LogOut />}
    />
  );
}
