/* Building blocks shared by AdminProfile and PublicProfile (Facebook-style account menu). */
"use client";

import type { ReactNode } from "react";
import { ChevronRight, LogOut, Monitor, Moon, Sun } from "lucide-react";
import { AppAvatar, AppAvatarFallback, AppAvatarImage } from "@/components/custom/app-avatar";
import { useOptionalI18n } from "@/context/i18n-provider";
import { ConfirmModal } from "@/components/shared/modal/confirm-modal";
import { AppDropdownMenuItem } from "@/components/custom/app-dropdown-menu";
import { useTheme, type ThemeMode } from "@/context/theme-provider";
import { getInitials } from "@/lib/access";
import { mediaUrl, type ImageSize } from "@/lib/media";
import { AppToggleButton } from "@/components/custom";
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
      <AppAvatarFallback className="bg-primary/10 text-sm font-bold text-primary">{getInitials(name)}</AppAvatarFallback>
    </AppAvatar>
  );
}

/** Top card: avatar + name + role, with a "see your profile" action (like Facebook). */
export function ProfileCard({
  name,
  email,
  src,
  roleName,
  actionLabel,
  onAction,
}: {
  name: string;
  email?: string;
  src?: string | null;
  roleName?: string | null;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="rounded-2xl bg-card p-2 shadow-md ring-1 ring-border/60">
      <AppDropdownMenuItem onSelect={onAction} className="gap-3 rounded-xl p-2">
        <ProfileAvatar name={name} src={src} className="h-12 w-12 ring-0" />
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold text-foreground">{name}</p>
          {roleName && <p className="text-xs font-medium text-primary">{roleName}</p>}
          {email && <p className="truncate text-xs text-muted-foreground">{email}</p>}
        </div>
      </AppDropdownMenuItem>
      <div className="mx-2 my-1 h-px bg-border" />
      <AppDropdownMenuItem
        onSelect={onAction}
        className="justify-center rounded-xl py-2 text-sm font-semibold text-primary focus:text-primary"
      >
        {actionLabel}
      </AppDropdownMenuItem>
    </div>
  );
}

/** Round grey icon + label + chevron row. */
export function MenuRow({
  icon,
  label,
  onSelect,
  chevron = true,
  danger = false,
}: {
  icon: ReactNode;
  label: string;
  onSelect: () => void;
  chevron?: boolean;
  danger?: boolean;
}) {
  return (
    <AppDropdownMenuItem
      onSelect={onSelect}
      className={cn("gap-3 rounded-xl px-2 py-2", danger && "text-destructive focus:bg-destructive/10 focus:text-destructive")}
    >
      <span
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-foreground",
          danger && "text-destructive",
        )}
      >
        {icon}
      </span>
      <span className="flex-1 text-[15px] font-medium">{label}</span>
      {chevron && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
    </AppDropdownMenuItem>
  );
}

const THEMES: { value: ThemeMode; icon: typeof Sun; labelKey: string }[] = [
  { value: "light", icon: Sun, labelKey: "theme.light" },
  { value: "dark", icon: Moon, labelKey: "theme.dark" },
  { value: "system", icon: Monitor, labelKey: "theme.auto" },
];

/** Inline iOS-style segmented control for the display theme. */
export function ThemeSegment() {
  const { theme, setTheme } = useTheme();
  const { t } = useOptionalI18n();
  return (
    <div className="mx-1 my-1 flex rounded-xl bg-muted p-1" onKeyDown={(e) => e.stopPropagation()}>
      {THEMES.map(({ value, icon: Icon, labelKey }) => (
        <AppToggleButton
          key={value}
          active={theme === value}
          onClick={(e) => {
            e.stopPropagation();
            setTheme(value);
          }}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition"
          activeClassName="bg-card text-foreground shadow-sm"
          inactiveClassName="text-muted-foreground hover:text-foreground"
        >
          <Icon className="h-3.5 w-3.5" />
          {t(labelKey)}
        </AppToggleButton>
      ))}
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
