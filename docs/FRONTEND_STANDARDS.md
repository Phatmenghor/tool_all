# Frontend standards (shadowtools/frontend)

Every page, feature and component follows these rules. They describe what the code already does best; new code and any file you touch must match.

## 1. Layers (one direction only)

```
app/<route>/page.tsx        thin page: picks the feature container, nothing else
  -> features/<name>/components/*     feature screens and modals (use shared components + hooks)
  -> features/<name>/hooks/*          local UI state and list helpers
  -> features/<name>/store/*          Redux Toolkit: models, state, slice, thunks, selectors
  -> features/<name>/services/*       the ONLY place that calls the API (endpoint strings live here)
  -> utils/axios, lib/errors          shared HTTP client and the one error-to-message function
```

- **One page = one feature.** A page file renders one feature container. Page-specific pieces live in that feature, not in `app/`.
- **Components never call axios.** They call a thunk (`dispatch(...)`) or a service function. Pages and components must not import `axiosClient*`.
- **Services** are plain async functions with typed input and output, endpoint written as a plain string constant at the top of the file (`const API = "/api/v1/admin/roles"`). Body-based POST for new endpoints where the backend uses it. Services return `data`, never the axios response.
- **Thunks** wrap services with `createApiThunk` (`utils/axios/apiWrapper.ts`): one friendly error string through `getErrorMessage`. Slices store `data`, `isLoading`, `error`. Selectors live in `store/selectors`.
- **Errors:** every call site handles failure: show `showToast` (or the form's inline error) with the message from `getErrorMessage`; no empty `catch`, no raw `console.error` as handling.
- **Models:** request, response and filter types live in `store/models` (or `<feature>.model.ts`). No `any`; use `unknown` and narrow. Component props are typed interfaces named `<Component>Props`.
- Simple CRUD screens may use `useServerList` plus a service; anything with shared or cached state uses a slice.

## 2. Shared components (reuse first, extend second, create third)

- **Every UI element comes from the shared set**, not only buttons and inputs: select, multi-select, combobox, textarea, checkbox, radio, switch, slider, date/time pickers, color input, tabs, segmented bar, chips, badges, cards, alerts, modals and confirm dialogs, dropdown menus, tooltips, popovers, tables and pagination, skeletons, progress, empty states, page headers, links, icons, images. Use `@/components/custom` (`App*`), `@/components/button` (`ActionButton`), `@/components/shared/form-field`, `@/components/shared/modal`, `@/components/shared/common/data-table`, `@/components/ui` (only inside the `App*` wrappers).
- **If a component is missing, add it once.** Put it in `components/custom` with typed props, `forwardRef` where it wraps a DOM element, accessible labels, a one-line header comment, a small test, and export it from `components/custom/index.ts`. Never keep a private copy inside a feature.
- **If a component lacks a prop you need, add the prop to the shared component** (optional, backwards compatible, default = current behaviour) and use it. Do not fork the component or wrap it in a one-off in your feature. Check the existing call sites still render the same (run their tests).
- **No raw `<button>`, `<input>`, `<select>`, `<textarea>`, `<dialog>`, hand-built tab bars, switches, tooltips, modals or badges in pages, features or workspace screens.** Raw elements are allowed only inside `components/custom`, `components/ui` and genuinely special DOM (the file input behind a dropzone, canvas, contenteditable).
- Styling: Tailwind utility classes and the design tokens already in use; no inline `style` except computed values.
- `docs/UI_KIT.md` lists every shared component with a usage example: update it when you add or change one.

## 3. Translation (English + Khmer)

- All user-visible text (labels, placeholders, buttons, tooltips, `aria-label`, titles, empty and error states, toasts) comes from `src/i18n/messages/en.json` and `kh.json` through `useOptionalI18n().t("namespace.key")`. Same keys in both files with the same `{placeholders}` (the parity test enforces it).
- Do not write `t("English", "ខ្មែរ")` pairs or hardcoded English strings in components. Add keys to both JSON files, grouped by feature namespace (`freeApi.keys.create`, `admin.roles.title`).
- Text that comes from the backend catalog or from engines is out of scope.

## 4. Formatting and comments

- 2-space indent, double quotes, semicolons, trailing commas, one statement per line, blank line between logical blocks and between functions. Run `npm run format` (Prettier) before committing.
- Comments are short and plain: one line at the top of every file saying what it is, one line above each exported component, hook, service function and non-obvious function saying what it does. No commented-out code, no change-history comments, no restating the code.
- Keep files focused: when a component passes about 300 lines, split subcomponents into the same feature folder.

## 5. Checks before a change counts as done

`npx tsc --noEmit` clean, `npx vitest run` for the touched areas passes, `npx eslint` on touched files has no new warnings, EN and KH keys match, no raw form elements or direct axios calls left in touched files.
