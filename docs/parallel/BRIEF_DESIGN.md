# iOS-inspired redesign (user instruction, 2026-12-28). Shared by Claude, Codex and Antigravity.
Done: tokens in src/styles/globals.css + tailwind.config.ts (palette, radius, sizes, system font, status colours), Button,
Card, dialog/popover/select radius. Never write hex or Tailwind palette classes in components; use the tokens:
background, card, popover, muted, secondary, accent, border, input, ring, primary (monochrome), muted-foreground,
and status colours info/success/warning/error/processing/network/pending/offline (bg-*, text-*, *-foreground, *-50).
Status colour only where it carries meaning; ordinary icons stay neutral. Always pair colour with a label or icon.
Sizes: buttons h-[var(--control-sm|md|lg)] (32/40/48), touch 44px, icons 16/20/24, radius lg=10 xl=12 2xl=16 3xl=20,
spacing 4/8/12/16/20/24/32/40, card padding 16-20, page padding 16-24, header 56-64 (var(--header-height)), tool
header 48-56 with a back-arrow icon button (no "back" words), title on one line. Weights normal/medium, not bold.
Numbers in metrics: tabular-nums. Transitions 150-250ms, honour reduced motion. No gradients or decorative effects.
Icon-only actions need an accessible name and a tooltip (AppIconButton). Reuse components/custom; no new duplicates.
Keep behaviour, props and API contracts. EN and KH, light and dark, phone to desktop, no horizontal overflow.
Not done until looked at in a browser: record it as unverified until then. No Docker builds or browser runs from a
worker (memory); tests only through scripts/with-lock.sh, targeted files. Do not commit.
