/** Helpers for utils. */
import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/* The component radius names from tailwind.config.ts, so a caller's rounded-full or rounded-none still wins over them. */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      radius: [
        "control",
        "control-sm",
        "control-lg",
        "nav-item",
        "menu",
        "menu-item",
        "popover",
        "tooltip",
        "alert",
        "panel",
        "editor",
        "code",
        "workspace",
        "card",
        "header",
        "dialog",
        "sheet",
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
