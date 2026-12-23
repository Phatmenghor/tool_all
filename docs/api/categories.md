# Categories API

Replaces the old "catalog" API (`/catalogs`). Everything is called **category** now. Hierarchy:

```
level 0  category      developer-tools
level 1  subcategory   developer-tools / nginx-tools
level 2  group         developer-tools / nginx-tools / configuration     (only where useful, e.g. Nginx, JSON)
```

Rules: every category has at least one subcategory; **every tool belongs to exactly one subcategory** (and optionally one group of it). A tool can additionally be **linked** into other nodes (`tool_category_links`) so a reused tool shows in several places without duplication. Slugs are unique across the whole tree (a slug alone identifies a node); the web path of a node is `/categories/<category>/<subcategory>/<group>`.

Envelope, errors, auth are the same as in `tool-usage.md`:

```json
{ "success": true, "message": "…", "data": { }, "timestamp": "2026-12-23T00:50:00.000+07:00" }
```

All new calls are `POST` with a JSON body (no path variables, no query params). `400` validation, `401` no token, `403` not admin, `404` unknown record, `409` conflict (`SLUG_TAKEN`, `CODE_TAKEN`, `CATEGORY_NOT_EMPTY`, ...), `422` rule violated. Public calls take the language from `Accept-Language` (`kh` or `km` -> Khmer, else English) or the optional query `?lang=en|kh`, as the existing `/public/tools/all`.
Pagination is the existing one: `pageNo` (1-based), `pageSize` (1-100), `search`, `sortBy`, `sortDirection`; responses use `PaginationResponse` (`content`, `pageNo`, `pageSize`, `totalElements`, `totalPages`, `last`... exactly as `/public/tools/all` returns today).

Migrations: `V56__category_hierarchy.sql` (schema + taxonomy + all 292 tools moved), `V57__nginx_tools.sql` (Nginx subcategory, 7 groups, 115 tools). Mapping table: `docs/CATEGORY_MIGRATION.md`.

---

## 1. Shapes

### `CategorySummary`

| field | type | notes |
|---|---|---|
| `id` | uuid | |
| `code` | string | stable, e.g. `cat_nginx_tools` |
| `name`, `description` | string | localized |
| `slug` | string | unique across all levels |
| `path` | string | slugs joined by `/`, e.g. `developer-tools/nginx-tools` |
| `level` | 0, 1, 2 | category, subcategory, group |
| `parentId`, `parentSlug` | uuid / string or absent | absent for level 0 |
| `icon` | string | icon key (lucide name) |
| `status` | `PLANNED` `ACTIVE` `DISABLED` | public calls only return non-disabled |
| `featured` | boolean | show on home/category highlight rows |
| `sortOrder` | int | order among siblings |
| `childCount` | int | direct children (subcategories of a category, groups of a subcategory) |
| `toolCount` | int | usable tools whose primary placement is exactly this node |
| `plannedTools` | int | all active tools in this node's subtree, incl. linked, usable or not |
| `implementedTools` | int | **usable** tools in the subtree, incl. linked. Use this for the "N tools" badge |
| `seoTitle`, `seoDescription`, `introContent` | string | localized |
| `createdAt`, `updatedAt`, `createdBy`, `updatedBy` | admin responses only | |

### `CategoryNode` (tree)

`CategorySummary` fields (without audit fields) plus `children: CategoryNode[]` (ordered by `sortOrder`).

### `ToolSummary` (changed)

Renamed fields: `catalogSlug/catalogName/catalogIcon` -> `categorySlug/categoryName/categoryIcon`. New: `subcategorySlug`, `subcategoryName`, `groupSlug`, `groupName` (absent if none), `path` (primary node path, e.g. `developer-tools/nginx-tools/configuration`), `featured`, `popular`, `newFlag`, `sortOrder`, `linked` (true only in node listings when the tool is shown in that node through a link rather than its primary placement). Everything else (`id, code, name, slug, shortDescription, strategy, engineCode, status, usable, audit fields`) is unchanged.

---

## 2. Public

### `POST /api/v1/public/categories/tree`

Whole active tree with counts (cache 1 min per language). Body optional `{}`. Categories without a usable tool are omitted, as are empty subcategories/groups.

Response `data`: `CategoryNode[]`

```json
[
  { "id": "…", "slug": "developer-tools", "path": "developer-tools", "level": 0, "name": "Developer Tools",
    "icon": "code", "featured": true, "childCount": 8, "toolCount": 0, "plannedTools": 330, "implementedTools": 330,
    "children": [
      { "slug": "nginx-tools", "path": "developer-tools/nginx-tools", "level": 1, "name": "Nginx Tools",
        "childCount": 7, "toolCount": 0, "implementedTools": 115,
        "children": [
          { "slug": "configuration", "path": "developer-tools/nginx-tools/configuration", "level": 2,
            "name": "Configuration", "childCount": 0, "toolCount": 12, "implementedTools": 12, "children": [] } ] } ] }
]
```

### `POST /api/v1/public/categories/list`

Flat list (combobox, sitemap-like uses). Body (all optional): `{ "level": 0, "parentSlug": "developer-tools", "search": "ngi", "featured": true }`. Response `data`: `CategorySummary[]` ordered by `sortOrder`.

### `POST /api/v1/public/categories/node`

Everything a category / subcategory / group page needs, in one call.

Request:

| field | type | notes |
|---|---|---|
| `path` | string[], required, 1-3 slugs | e.g. `["developer-tools","nginx-tools","configuration"]`. Must be a real chain (parent -> child); otherwise `404` |
| `search` | string | filters the tools list by name / description / keywords / slug |
| `featured`, `popular` | boolean | filter the tools list |
| `strategy` | string | `CLIENT_SIDE` / `SERVER_API` |
| `pageNo`, `pageSize`, `sortBy`, `sortDirection` | pagination | `pageSize` up to 100. Default order: group sort order, then tool sort order (`sortBy` ignored unless `name`, `useCount`, `createdAt`) |

Response `data`:

```json
{
  "node": { "...CategorySummary": "..." },
  "breadcrumbs": [ { "name": "Developer Tools", "slug": "developer-tools", "path": "developer-tools", "level": 0 },
                   { "name": "Nginx Tools", "slug": "nginx-tools", "path": "developer-tools/nginx-tools", "level": 1 } ],
  "children": [ "CategorySummary (one level down, with counts)" ],
  "tools": { "content": ["ToolSummary (subtree: primary + linked)"], "pageNo": 1, "pageSize": 24, "totalElements": 115, "totalPages": 5 },
  "featuredTools": [ "ToolSummary, max 8, featured in this subtree" ],
  "popularTools": [ "ToolSummary, max 8, by usage in this subtree" ],
  "relatedNodes": [ "CategorySummary: siblings (same parent), or other categories for level 0; max 8" ]
}
```

`tools` for a category contains all usable tools of its subcategories and groups; for a subcategory those of its groups too. Each `ToolSummary` carries `groupSlug/groupName`, so a page can render group sections; to show one group alone call with the group's path. Sample:

```bash
curl -X POST http://localhost:8081/api/v1/public/categories/node -H 'Content-Type: application/json' \
  -d '{"path":["developer-tools","nginx-tools"],"pageNo":1,"pageSize":100}'
```

### `POST /api/v1/public/categories/redirects`

Body `{}`. Response `data`: `[ { "oldSlug": "json-tools", "path": "developer-tools/json-tools" } ]` — old top-level category slugs (`/tools/<oldSlug>`, old API `catalogSlug`) with the new node path. The website redirects `/tools/<oldSlug>` -> `/categories/<path>` (308). Also in `docs/CATEGORY_MIGRATION.md`.

### `POST /api/v1/public/tools/all` (existing, extended)

Same body as before with `catalogSlug`/`catalogName` renamed and new filters:

| field | notes |
|---|---|
| `categorySlug` | slug of a **category** node: tools in it or its subtree, primary or linked |
| `subcategorySlug` | slug of a subcategory node (same subtree rule) |
| `groupSlug` | slug of a group node |
| `featured`, `popular` | boolean |
| `strategy`, `usableOnly`, `status`, `search`, paging | unchanged |

Unchanged public reads: `GET /public/tools/popular`, `GET /public/tools/recent`, `GET /public/tools/{slug}` (tool detail now has `subcategory`, `group`, `breadcrumbs` and `links` (extra nodes the tool is linked into) next to the former fields), `GET /public/sitemap` (now also lists `/categories/<path>` of every non-empty node). `GET /public/catalogs` is removed; use `/public/categories/list`.

---

## 3. Admin (`ROLE` admin, `/api/v1/admin/...`)

### Categories / subcategories / groups

All bodies are validated. Level is derived from `parentId`: no parent = category, parent is a category = subcategory, parent is a subcategory = group. Max depth 3.

| call | body | result |
|---|---|---|
| `POST /admin/categories/tree` | `{}` | `CategoryNode[]` for **all** statuses incl. empty/disabled, with counts |
| `POST /admin/categories/all` | `{ search, level?, parentId?, status?, featured?, pageNo, pageSize, sortBy, sortDirection }` | `PaginationResponse<CategorySummary>` |
| `POST /admin/categories/get` | `{ "id": "uuid" }` | `CategorySummary` + `translations` (see below) |
| `POST /admin/categories/create` | `{ parentId?, name, slug, icon?, description?, status?, featured?, seoTitle?, seoDescription?, introContent?, translations? }` | `201`, `CategorySummary`. Appended last among siblings. `409 SLUG_TAKEN` |
| `POST /admin/categories/update` | `{ id, name?, slug?, icon?, description?, status?, featured?, seoTitle?, seoDescription?, introContent?, translations? }` | `CategorySummary`. Only supplied fields change; `parentId` is not changed here (use `move`) |
| `POST /admin/categories/delete` | `{ id }` | soft delete. `409 CATEGORY_NOT_EMPTY` if it has child nodes, tools (primary) or links: move them first. Frees code/slug |
| `POST /admin/categories/reorder` | `{ parentId?, ids: ["uuid", …] }` | sets `sortOrder` 1..n in the given order for these siblings (`ids` must be exactly the active children of `parentId`, or all categories when absent). Returns the new `CategorySummary[]` |
| `POST /admin/categories/move` | `{ id, newParentId?, position? }` | re-parents a node (and its subtree); levels and the tools' denormalized category/subcategory/group are recomputed; `422` if the result would be deeper than 3 levels or a subcategory would end up without a parent category (tools must always stay in a subcategory), or the target is the node itself / a descendant. `position` (1-based) optional, default last |

`translations` is `{ "en": {name, description, seoTitle, seoDescription, introContent}, "kh": {…} }`; supplied locales are replaced, missing ones left alone.

### Tool placement

A tool must always have a primary subcategory. `POST /admin/tools` (create) takes `subcategoryId` (required, replaces `catalogId`) and optional `groupId`; `PUT /admin/tools/{id}` takes optional `subcategoryId` / `groupId` (`groupId: null` is not sent = unchanged; use `place` below to clear).

| call | body | result |
|---|---|---|
| `POST /admin/categories/tools/move` | `{ toolId, subcategoryId, groupId? }` | sets the primary placement (category derived from the subcategory; `groupId` must be a group of that subcategory or absent to clear) -> `ToolSummary` |
| `POST /admin/categories/tools/link` | `{ toolId, nodeId }` | links the tool into any other node (category, subcategory or group) -> `{ toolId, links: [CategorySummary] }`. `409` if it is its primary node or already linked |
| `POST /admin/categories/tools/unlink` | `{ toolId, nodeId }` | removes a link -> same shape |
| `POST /admin/categories/tools/list` | `{ nodeId, pageNo, pageSize, search? }` | admin list of the tools placed in / linked into a node, `ToolSummary` + `linked` |

Counts (`childCount`, `toolCount`, `plannedTools`, `implementedTools`) are derived live from the tools, links and statuses on every call (never stale), caches are evicted on each write.

Admin tool filters (`POST /admin/tools/all`) accept the same `categorySlug / subcategorySlug / groupSlug / featured / popular` fields as the public search.

---

## 4. Taxonomy after V56 / V57 (slug: name)

```
developer-tools  Developer Tools
  json-tools      JSON            (groups: json-view-edit, json-transform, json-query-analyze, json-code-models, json-schema)
  data-formats    Data Formats
  encoding        Encoding & Decoding
  sql-tools       SQL
  security-tools  Security Tools
  api-tools       API Tools
  nginx-tools     Nginx Tools     (groups: see docs/nginx-tools-manifest.json)
  other-dev-tools Other Tools
documents        Documents
  pdf-tools · office-tools · text-tools
images-design    Images & Design
  image-tools · color-tools · qr-barcode-tools
audio-video      Audio & Video
  audio-tools · video-tools
calculators-converters  Calculators & Converters
  calculators · unit-converters · date-time-tools
files-data       Files & Data
  archive-tools · csv-excel-tools · security-privacy
```

The exact final list (with slugs of groups and per-node tool counts) is in `docs/CATEGORY_MIGRATION.md`; `POST /public/categories/tree` is authoritative at runtime.
