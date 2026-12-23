# Tool workspace (frontend)

Every browser-only tool (`strategy = CLIENT_SIDE`) opens in one shared full-screen workspace.
Code: `shadowtools/frontend/src/workspace/`. Tests: `src/workspace/__tests__/`.

## What a visitor gets
- Two resizable panes (drag, or arrow keys on the divider; Enter resets). Flip side-by-side / stacked. Focus mode (Esc exits) fills the screen. On a phone the panes become tabs and options open in a bottom sheet.
- Options sit behind one **Options** button (count badge, summary beside it, "More options", Reset).
- Live results for cheap tools; Run (or Regenerate) for the rest. Status bar: validity, input size, output size, time.
- Result views: text, Tree, Table (lists of records), Diff (formatters), report, file preview; Copy, Download, Preview, **Send to** another tool.
- Remembered on this device only: options (never textarea content or secrets), panel sizes, flip, recent tools, a small result history. Share link (`?s=`) carries options and small text inputs, never files or secrets.
- Tool opens are counted once per intentional open by `ToolOpenTracker` (see Tracking).

## How a tool gets its screen
`lib/infer.ts` works out the layout from the catalog definition and engine, so **no tool needs code**:

| Layout | When | Left pane | Right pane |
|---|---|---|---|
| `editor-output` | has a text input (engine text box or textarea options) | code editor(s) | result |
| `form-result` | numbers/selects only (calculators, generators) | form + Run | result/report |
| `file-batch` | has file rules | dropzone, list, assists | results list + preview |

Small forms (<= 6 fields) show every field; larger ones keep free inputs in the form and put settings in the popover. Required non-textarea fields in editor/file tools stay inline (never in the popover).

## Extending (family agents)
Add one file `src/workspace/screens/<family>.ts` and import it in `screens/index.ts`.

```ts
import { registerCatalogScreen, registerToolScreen } from "../registry";

registerCatalogScreen("text-tools", { layout: "editor-output" });          // defaults for a catalog
registerToolScreen("json-to-typescript", {                                   // one tool
  basicOptions: ["kind", "export", "indent", "readonly"],                    // shown first in the popover
  inputLanguage: "json", outputLanguage: "typescript",                       // syntax tint
  panels: { output: (p) => <MyResult {...p} /> },                            // replace one panel
  // Layout: (p) => <Whole {...p} />,   // or replace the whole layout
  // legacy: true,                      // fall back to the previous page
});
```
`ToolScreen`: `layout`, `Layout`, `panels.{input,output,options}`, `basicOptions`, `inputLanguage`, `outputLanguage`, `live`, `legacy`. Catalog and tool screens merge (panels one by one).
Custom panels get `LayoutProps` (`detail, engine, shape, session, runner, examples, onSample, applyExample, screen, previewMode`). Reusable parts are exported from `@/workspace`: `WorkspaceShell`, `ResizablePanels`, `OptionsPopover`, `PaneFrame`/`PaneButton`, `InputEditor`, `ResultPane`, `BatchResults`, `RunBar`, `CodeEditor`, `CodeView`, `TreeView`, `TableView`, `DiffView`, `FilePreview`, `registerSendTargets`.
Send-to targets: `registerSendTargets("json" | "text", [{ slug, label }])`; the receiving tool is filled automatically.
Custom UIs registered in `src/tools/ui-registry.tsx` (the migrated PDF tools) still take precedence; the PDF/image/media families replace them by registering a screen and removing the entry.

## Tracking
`ToolOpenTracker` (placed once in `components/site/tool-page.tsx`) -> `useToolOpenTracking(slug)` -> `POST /api/v1/public/tool-usage/track` body `{ "toolSlug", "openId" }`. One request per intentional open: waits until the tab is visible and idle (prefetch/prerender never count), de-duplicates StrictMode/re-render/reload within 2 s (memory + sessionStorage), no client retry (the server must treat `openId` as idempotent), `keepalive` fetch, Bearer token when signed in, failures ignored. Sends nothing else: no inputs, files or results. Admin previews do not mount it.

## State
Redux slice `workspace` (`state/workspace-slice.ts`), saved to `localStorage["st.workspace.v1"]` (`state/persist.ts`, focus mode is never saved). Hooks: `useWorkspaceStorage`, `useToolLayout`.

## Verifying
`npx tsc --noEmit`, `npx vitest run`, and `next dev --webpack -p 3100` (Turbopack cannot follow a symlinked `node_modules` in a worktree). Legacy page tests mock `@/workspace` (`usesWorkspace -> false`).
