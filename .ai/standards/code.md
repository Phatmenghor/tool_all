# Code standards (frontend; backend follows its existing package layout)

- Layers, one direction: `app/<route>/page.tsx` (thin) -> `features/<name>/components` -> `hooks` -> `store`
  (Redux Toolkit) -> `services` (the only place that calls the API) -> `utils/axios`, `lib/errors`.
- Components never call axios; they dispatch a thunk (`createApiThunk`) or call a service.
- Typed models in `store/models`; no `any`. Props interface `<Component>Props`.
- Every call site handles failure (`showToast` or inline error with `getErrorMessage`); no empty `catch`.
- UI only from shared components (`components/custom`, `components/button`, `components/shared`); no raw
  `<button>/<input>/<select>/<textarea>/<table>/<img>` outside `components/custom` and `components/ui`.
- Missing prop: add it (optional, default = current behaviour). Missing component: add it once in `components/custom`
  with types, accessible labels, a one-line header comment, a test and a barrel export; then regenerate the reference.
- 2 spaces, double quotes, semicolons, trailing commas; Prettier. A one-line comment at the top of each file and above
  exported symbols; no commented-out code or change history. Split components past about 300 lines.
- Check `package.json` / `pom.xml` before adding a dependency; justify licence, size, maintenance; lazy-load heavy ones.

Developer documentation (adding a tool, workspace, component table): `docs/DEVELOPMENT.md`.
