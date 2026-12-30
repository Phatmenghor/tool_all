# Task: modern, minimal, iOS-inspired polish of the SHARED design system

You own ONLY: learning-mode/frontend/src/styles/globals.css, src/components/ui/, src/components/custom/, and
tailwind.config.ts. Edit nothing else. You may run read-only shell commands. Do not run builds, tests, servers or Docker (a browser test sweep is running). Never read .env. Do not commit.
Follow AGENTS.md, docs/FRONTEND_STANDARDS.md and docs/UI_KIT.md. Keep the brand identity and component APIs
(props, data-testid, aria) unchanged; no new dependencies.

Goals: one consistent scale for radius, spacing, shadow, control height and type; calm iOS-like surfaces in light and
dark; touch targets at least 40px on touch screens (use pointer-coarse, keep desktop density); visible focus rings;
WCAG AA contrast for text and controls in both themes; Khmer text must not clip (line height); short transitions that
respect prefers-reduced-motion; glass/blur only on sticky bars, if at all. Do not add decoration.
Restraint matters: small, central, safe changes that improve all 6,000 tool pages. Remove duplication you find inside
your own files only.

End with: files changed, what changed and why, contrast values you checked, and what you did not do.
