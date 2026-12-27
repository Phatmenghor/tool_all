Reviewed all 21 screenshots (skipping the 5 404 capture artefacts: `desktop-base64-encode.png`, `desktop-diff-checker.png`, `desktop-image-compressor.png`, `desktop-qr-code-generator.png`, and `desktop-unit-converter.png`).

### Top UI/UX Findings (Most Important First)

1. **Primary "Run" CTA missing above the fold despite empty state instructing to "press Run"**
   - **Screenshots:** [desktop-color-picker.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-color-picker.png), [desktop-cron-expression-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-cron-expression-generator.png), [desktop-docker-compose-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-docker-compose-generator.png), [desktop-jwt-decoder.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-jwt-decoder.png), [desktop-mime-type-detector.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-mime-type-detector.png), [desktop-yaml-validator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-yaml-validator.png) (also no visible Regenerate button in [desktop-password-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-password-generator.png) and [desktop-uuid-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-uuid-generator.png))
   - **Problem:** The RESULT pane states `"Add your input and press Run to see the result."`, yet the oversized workspace pushes the Run button below the viewport fold so no primary action is visible on screen.
   - **Fix:** Constrain the workspace container to the remaining viewport height with a sticky action footer, or place the primary **Run / Generate** button directly in the top workspace toolbar.

2. **Excessive top chrome (~285px) and oversized workspace panes create massive wasted space**
   - **Screenshots:** All 13 tool pages, most acutely [desktop-color-picker.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-color-picker.png), [desktop-uuid-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-uuid-generator.png), [desktop-password-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-password-generator.png), [desktop-mime-type-detector.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-mime-type-detector.png), [desktop-merge-pdf.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-merge-pdf.png)
   - **Problem:** Six stacked header bars (navbar, breadcrumb, title/subtitle, tabs, meta bar, pane header) consume ~36% of an 800px viewport before the first input, while the tall fixed-height split pane leaves 60–75% of the canvas empty below 3–5 fields or a 1-line output.
   - **Fix:** Move `Tool / Documentation / Examples` tabs inline with the title header (or fold `On your device` into the header) to reclaim ~80–100px, and size form/generator workspaces to fit content with a moderate `min-height` (~420px) instead of overflowing the viewport.

3. **Two-column form inputs misalign vertically whenever a label wraps to two lines**
   - **Screenshots:** [desktop-docker-compose-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-docker-compose-generator.png), [desktop-totp-2fa-authenticator-helper.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-totp-2fa-authenticator-helper.png)
   - **Problem:** Multi-line labels (`Container image reference, including a tag or digest when needed.`, `Profile that activates the generated settings.`, `Compute for this time (Unix seconds, empty = now)`) push their input boxes ~16px lower than their 1-line row neighbors, breaking horizontal alignment (and clipping the bottom-left input at the viewport edge in Docker Compose).
   - **Fix:** Bottom-align controls within each 2-column row (`items-end` / `flex flex-col justify-between`) and keep labels to 1–3 words, moving explanatory prose to helper text below the field.

4. **WCAG contrast failure on white icons over neon lime/yellow badges + generic repeated wrench icons**
   - **Screenshots:** [desktop-tools.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-tools.png), [desktop-categories.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-categories.png)
   - **Problem:** White wrench icons on bright lime-green (`Git Old Tag Cleanup Planner`, `Git Worktree List Command Generator`, `Git Repository Object Inspector`) and yellow (`Git File Change Frequency Analyzer`) squares fall below 2:1 contrast (WCAG requires ≥ 3:1), and all 12 visible cards on `desktop-tools.png` (plus 6 of 12 on `desktop-categories.png`) repeat the exact same wrench icon.
   - **Fix:** Replace neon fills with soft pastel badge backgrounds (e.g., `bg-emerald-50`, `bg-amber-50`) paired with dark `600/700`-shade icons (≥ 4.5:1 contrast), and assign distinct category/tool icons.

5. **Unstyled raw red warning paragraphs look like validation errors and mix privacy notes with security alerts**
   - **Screenshot:** [desktop-jwt-decoder.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-jwt-decoder.png)
   - **Problem:** Three stacked paragraphs of plain red text sit directly on the pane background above `Token *` with no container or icon—making a positive privacy note (`Inputs stay in this browser...`, duplicating the green `On your device` badge) read like a form error alongside the security warning.
   - **Fix:** Remove the duplicate privacy sentence and place the untrusted-token warning inside a compact amber callout banner (`bg-amber-50 border-amber-200 text-amber-900`) with a warning icon.

6. **Half-width orphan inputs waste space and clip long values and placeholders**
   - **Screenshots:** [desktop-regex-tester.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-regex-tester.png), [desktop-docker-compose-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-docker-compose-generator.png), [desktop-jwt-decoder.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-jwt-decoder.png), [desktop-cron-expression-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-cron-expression-generator.png), [desktop-password-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-password-generator.png), [desktop-color-picker.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-color-picker.png), [desktop-uuid-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-uuid-generator.png)
   - **Problem:** `Pattern *` sits at ~35% width directly under a full-width `Common regex preset` select; `nginxinc/nginx-unprivileged:1.28-` and `Enter profile that activates the ger` are visibly truncated inside half-width boxes; and solo fields (`Command`, `Current time (override)`, `Options`, `Exclude characters`) leave an awkward empty column beside them.
   - **Fix:** Span long text fields (`Pattern`, `Container image`, `Command`, `Profile`, `Current time`) and any single-item final row across both columns (`col-span-2`).

7. **Vertically centered category cards break title alignment across rows**
   - **Screenshot:** [desktop-categories.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-categories.png)
   - **Problem:** Centering each card's text vertically causes shorter cards (`Data Formats`, `Encryption & Hashing`, `XML Tools`) to start their titles 20–30px lower than taller neighbors (`JSON`, `SQL Tools`, `API Tools`), breaking horizontal scanlines. (Also visible: `"1 tools"` grammar bug on `Free APIs` and total count `6036` vs `6018` on `desktop-tools.png`.)
   - **Fix:** Top-align card icons and text (`items-start`), clamp descriptions to 3 lines (`line-clamp-3`) for tighter uniform cards, and fix singular pluralization (`1 tool`).

8. **Inconsistent filter input borders, corner radii, and low-contrast outlines across catalog pages**
   - **Screenshots:** [desktop-tools.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-tools.png), [desktop-categories.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-categories.png)
   - **Problem:** On `desktop-tools.png`, `All categories` has a crisp dark border while the adjacent `Search tools` pill has a barely visible light-grey border (< 1.5:1 contrast); on `desktop-categories.png`, `Search categories` switches to a dark-bordered rounded rectangle (`~10px` radius) instead of a pill.
   - **Fix:** Standardize all catalog filter selects and search inputs to one component (`40px` height, matching radius, and ≥ 3:1 border contrast such as `#94a3b8` on white).

9. **Duplicate search bars on catalog pages and missing active state in top navigation**
   - **Screenshots:** [desktop-tools.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-tools.png), [desktop-categories.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-categories.png)
   - **Problem:** Both pages render a global search input in the navbar directly above a second search bar on the page, while the current nav item (`All tools` / `Categories`) has no active indicator (and the pink `Favorites` heart draws more visual weight than the active route).
   - **Fix:** Highlight the active top-level nav link, keep the `Favorites` heart neutral until active, and either hide the duplicate search input or relabel the page field `"Filter this list..."`.

10. **Low-contrast disabled toolbar buttons, editor placeholders, and inactive pane tabs**
    - **Screenshots:** [desktop-json-formatter.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-json-formatter.png), [desktop-sql-formatter.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-sql-formatter.png), [desktop-yaml-validator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-yaml-validator.png), [desktop-regex-tester.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-regex-tester.png), [desktop-merge-pdf.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-merge-pdf.png)
    - **Problem:** Disabled buttons (`Format`, `Minify`, `Clear`), line numbers/placeholders on the light-grey editor canvas, and the inactive `RESULT` tab in `desktop-merge-pdf.png` appear in pale grey-on-grey (~2:1 contrast), reducing legibility.
    - **Fix:** Darken inactive tabs, placeholders, and helper labels to at least `slate-500` (`#64748b`, ≥ 4.5:1) and render disabled controls from a darker base with consistent opacity so labels remain legible.

11. **Inconsistent pane headers: missing left header in Regex Tester, full-sentence all-caps header in YAML Validator, and cramped tab pill in Merge PDF**
    - **Screenshots:** [desktop-regex-tester.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-regex-tester.png), [desktop-yaml-validator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-yaml-validator.png), [desktop-merge-pdf.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-merge-pdf.png)
    - **Problem:** `desktop-regex-tester.png` omits the left pane header so the horizontal border under `RESULT` stops abruptly at the split divider; `desktop-yaml-validator.png` puts a full sentence with a period in all-caps (`INPUT TEXT IN THE FORMAT SHOWN IN THE EXAMPLE.`) and leaves the editor with no placeholder; `desktop-merge-pdf.png`'s active `PAGES` pill crowds the top/bottom divider lines.
    - **Fix:** Enforce a consistent `40px` pane header bar across both panes on all tools, shorten the YAML header to `YAML` (moving guidance to the editor placeholder), and give the `PAGES / RESULT` tabs balanced vertical padding.

12. **Single-value outputs displayed in tiny code editors with an empty trailing line `2`**
    - **Screenshots:** [desktop-password-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-password-generator.png), [desktop-uuid-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-uuid-generator.png)
    - **Problem:** A single generated password or UUID renders at small monospace size with line numbers `1` and an empty trailing line `2`, wasting the entire right pane and feeling much less scannable than the result card in [desktop-totp-2fa-authenticator-helper.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-totp-2fa-authenticator-helper.png).
    - **Fix:** Strip the trailing newline and display single outputs in a large, high-contrast copyable result card (switching to a numbered code list only when generating multiple items).

13. **Truncated tool subtitles with raw code identifiers and prematurely clipped settings summary**
    - **Screenshots:** [desktop-color-picker.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-color-picker.png), [desktop-cron-expression-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-cron-expression-generator.png), [desktop-password-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-password-generator.png)
    - **Problem:** `desktop-color-picker.png` exposes raw parameter names (`processes color, precision, uppercase, modernSyntax...`) and truncates with `...`; `desktop-cron-expression-generator.png` clips mid-sentence (`EventBridge and...`); and `desktop-password-generator.png` clips `Uppercase letters (A...` despite ~200px of empty space to its left.
    - **Fix:** Write concise human subtitles (≤ 110 characters) that never wrap or clip, and widen or abbreviate toolbar summaries (`Random · a–z · A–Z · 0–9 · Symbols`).

14. **Ambiguous floating tokens and tiny unlabeled icon-only actions in workspace top-right toolbar**
    - **Screenshots:** [desktop-yaml-validator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-yaml-validator.png), [desktop-mime-type-detector.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-mime-type-detector.png), [desktop-cron-expression-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-cron-expression-generator.png), [desktop-json-formatter.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-json-formatter.png), [desktop-sql-formatter.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-sql-formatter.png), [desktop-regex-tester.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-regex-tester.png)
    - **Problem:** Floating tokens like `1.2` or `auto` sit next to 4–5 tiny, borderless icons (`sliders`, `link`, `history`, `layout`, `expand`) with no visual cue that the summary is an interactive settings trigger or what each icon does.
    - **Fix:** Combine the summary and sliders icon into a single bordered pill button (e.g., `YAML 1.2` / `Mode: auto`) and give icon-only controls uniform `32px` hit targets with subtle hover/border states and tooltips.

15. **Non-standard boolean control, missing color picker canvas, and cryptic abbreviated labels**
    - **Screenshots:** [desktop-docker-compose-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-docker-compose-generator.png), [desktop-color-picker.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-color-picker.png), [desktop-cron-expression-generator.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-cron-expression-generator.png)
    - **Problem:** `Include a service health check.` uses a full-size text-input frame containing a circle + `Disabled` (resembling a disabled text field instead of a switch), and labels end with periods; `desktop-color-picker.png` detaches the blue swatch from `#1e90ff` with slightly mismatched visual weight and offers no interactive picker canvas/sliders; `desktop-cron-expression-generator.png` uses unexplained abbreviations (`Dom`, `From`, `Count`).
    - **Fix:** Render booleans as standard toggle switches, embed the color swatch inside the hex input alongside an interactive color picker, and use clear labels (`Day of month`, `Start date`, `Next runs`) without trailing periods.

16. **Inconsistent button heights/affordances, conflicting live countdown, and mid-word URI wrap in TOTP Helper**
    - **Screenshot:** [desktop-totp-2fa-authenticator-helper.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-totp-2fa-authenticator-helper.png)
    - **Problem:** Three mismatched control heights/styles stack in the left column (`Try a sample` blue pill, `40px` inputs, `32px` white-bordered `New random secret` button); the fixed timestamp `1700000000` contradicts the live `New code in 29s` countdown bar; the `otpauth://` URI breaks mid-value (`SHA` / `1&digits=6`); and `Setup link` looks like plain text rather than a copy button.
    - **Fix:** Align `New random secret` with standard control heights (or place it inline with the secret field), hide the live countdown when a custom Unix timestamp is set, style `Copy setup link` as a bordered secondary button, and break the URI cleanly at query separators.

17. **Login page shows wrong brand icon, no escape navigation, heavy shadow, and inconsistent form/link styling**
    - **Screenshot:** [desktop-login.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-login.png)
    - **Problem:** The card displays a generic wrench icon instead of the ShadowTools lightning-bolt logo and offers no link back to Home; the outer drop shadow creates a muddy halo; `Email  *` has noticeably wider asterisk spacing than `Password *` (and required asterisks are redundant on a 2-field login form); and underlined grey `Forgot password?` clashes with un-underlined blue `Create account`.
    - **Fix:** Use the actual ShadowTools logo + wordmark linking home, soften the shadow with a crisp `1px` border, remove redundant asterisks, and unify link styling (moving `Forgot password?` inline above the password input).

18. **Raw markdown backticks, mid-word truncation, and repetitive category footers on All Tools cards**
    - **Screenshot:** [desktop-tools.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-tools.png)
    - **Problem:** Descriptions display literal backticks (``from `name date` lines`` on `Git Old Tag Cleanup Planner`), truncate mid-word (`...involved an...`, `...project and A...`), repeat `"Developer Tools"` identically on every card footer, and use oversized padding/radius around short content.
    - **Fix:** Strip markdown backticks from card excerpts, clamp cleanly at word boundaries, replace the repeated top-level category footer with the specific subcategory pill (e.g., `Git`), and tighten card padding/radius (`12–16px`).

19. **Missing empty-state icon and section divider in Merge PDF**
    - **Screenshot:** [desktop-merge-pdf.png](file:///Users/shadow/Freelance/tool_all/backups/audit/desktop-merge-pdf.png)
    - **Problem:** Unlike every other tool's empty RESULT pane (which centers an icon above the prompt), Merge PDF shows bare floating text (`Add a file to see its pages here.`), and the `OPTIONS` micro-label sits directly below the dropzone with no separating divider.
    - **Fix:** Add a matching document/pages empty-state icon in the right pane and a subtle horizontal divider above `OPTIONS`.
