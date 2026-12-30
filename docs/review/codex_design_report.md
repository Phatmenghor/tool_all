Completed the shared design-system polish. The light and dark themes now use one scale for radius, spacing, shadows, control heights, and type. Shared controls have 40 px minimum targets on coarse pointers, visible keyboard focus, and more line height for Khmer. Transitions use a 120–200 ms scale and respect reduced-motion preferences. The blanket blur rule and shared dialog blur were removed.

### Files changed

- [globals.css](/Users/shadow/Freelance/tool_all/learning-mode/frontend/src/styles/globals.css) and [tailwind.config.ts](/Users/shadow/Freelance/tool_all/learning-mode/frontend/tailwind.config.ts) hold the shared tokens and interaction styles.
- [components/ui](/Users/shadow/Freelance/tool_all/learning-mode/frontend/src/components/ui) updates cover alerts, badges, buttons, cards, checkboxes, dialogs, dropdown menus, inputs, labels, popovers, selects, sheets, textareas, and tooltips.
- [components/custom](/Users/shadow/Freelance/tool_all/learning-mode/frontend/src/components/custom) updates apply those styles to the shared wrappers, pickers, editor, tabs, and toggles. The project checkpoint records the work.

### Contrast checked

Minimum calculated ratios across the checked backgrounds and states.

| Pair | Light | Dark |
|---|---:|---:|
| Body text | 16.30:1 | 17.16:1 |
| Muted text and placeholders | 6.11:1 | 5.56:1 |
| Primary button text | 6.68:1 | 7.94:1 |
| Destructive button text | 5.96:1 | 6.60:1 |
| Accent text | 5.51:1 | 5.12:1 |
| Status text, lowest checked pair | 4.84:1 | 5.31:1 |
| Field outlines | 3.72:1 | 3.90:1 |
| Focus outlines | 5.67:1 | 5.86:1 |

All 16 checked pairs met the applicable WCAG AA contrast threshold in both themes. CSS and TSX syntax checks and `git diff --check` passed.

Per the brief, builds, test runners, browser checks, servers, and Docker were skipped. Rendered Khmer clipping, touch layout, and page-level accessibility remain unverified. No dependencies, commits, or pushes were added.