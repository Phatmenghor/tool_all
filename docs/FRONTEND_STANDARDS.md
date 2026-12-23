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

## 2. Shared components (reuse first, create second)

- Use `@/components/custom` (`AppButton`, `AppInput`, `AppSelect`, `AppTextarea`, `AppCheckboxField`, `AppModal`, `AppBadge`, `AppAlert`, `AppCard`, `AppLink`, ...), `@/components/button` (`ActionButton`), `@/components/shared/form-field` (`TextField`, `SelectField`, `TextAreaField`, ...), `@/components/shared/modal`, `@/components/shared/common/data-table`.
- **No raw `<button>`, `<input>`, `<select>`, `<textarea>` in pages, features or workspace screens.** Use the shared component. If a needed variant does not exist (icon-only button, link-style button, chip/toggle, tab button, labelled field with hint and error), add it ONCE to `components/custom` with typed props, export it from `components/custom/index.ts`, and reuse it everywhere. Do not make a private copy in a feature.
- Raw elements are allowed only inside `components/custom`, `components/ui` and genuinely special DOM (file input behind a dropzone, canvas, contenteditable).
- Styling: Tailwind utility classes and the design tokens already in use; no inline `style` except for computed values.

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
