"use client";

/** Theme toggle component (site area). */
import { useSyncExternalStore } from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { AppButton } from "@/components/custom";
import {
  AppDropdownMenu,
  AppDropdownMenuContent,
  AppDropdownMenuItem,
  AppDropdownMenuTrigger,
} from "@/components/custom/app-dropdown-menu";
import { useTheme, type ThemeMode } from "@/context/theme-provider";
import { useI18n } from "@/context/i18n-provider";

const OPTIONS: { value: ThemeMode; labelKey: string; icon: typeof Sun }[] = [
  { value: "light", labelKey: "theme.light", icon: Sun },
  { value: "dark", labelKey: "theme.dark", icon: Moon },
  { value: "system", labelKey: "theme.system", icon: Monitor },
];

export function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { t } = useI18n();
  // false while server-rendering / hydrating, true afterwards (avoids a theme icon mismatch)
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const ActiveIcon = !mounted ? Sun : resolvedTheme === "dark" ? Moon : Sun;

  return (
    <AppDropdownMenu>
      <AppDropdownMenuTrigger asChild>
        <AppButton type="button" variant="ghost" size="icon" aria-label={t("theme.label")} className="rounded-full">
          <ActiveIcon className="h-4 w-4 transition-transform duration-200" />
        </AppButton>
      </AppDropdownMenuTrigger>
      <AppDropdownMenuContent align="end" className="w-36">
        {OPTIONS.map(({ value, labelKey, icon: Icon }) => (
          <AppDropdownMenuItem key={value} onClick={() => setTheme(value)} className="flex min-h-11 items-center justify-between">
            <span className="flex items-center gap-2">
              <Icon className="h-4 w-4 text-muted-foreground" />
              <span>{t(labelKey)}</span>
            </span>
            {mounted && theme === value && <Check className="h-3.5 w-3.5 text-primary" />}
          </AppDropdownMenuItem>
        ))}
      </AppDropdownMenuContent>
    </AppDropdownMenu>
  );
}
