TASK: Restructure shadowtools-free-api to follow the backend structure of the reference project movie-mmo/backend (D:/Development/tool_all/movie-mmo/backend, read only; it is a clone, do not edit it).
Do not commit/push/git mv (.git is read-only for you), do not run tests/Docker/builds (blocked); edit files only. A reviewer runs mvn test afterwards. Do not touch other projects. Keep every route, method and JSON shape exactly (273 operations in shadowtools-free-api/matrix.csv; envelope {success,code,message,data,total|pagination}).
Record progress in shadowtools-free-api/RESTRUCTURE_PROGRESS.md and resume from it.

STYLE RULES (copy movie-mmo exactly)
- Package root com.shadowtools.free with config/, exception/, security/, shared/{aop,component,constant,domain,dto,enums,mapper,pagination,specification}, features/<feature>/{controller,dto/{request,response,filter},mapper,models,repository,service/impl,specification}.
- NO Java records anywhere. Use Lombok classes: @Getter @Setter, @Builder/@NoArgsConstructor/@AllArgsConstructor for DTOs, @RequiredArgsConstructor for beans, @Slf4j for logging. Entities extend a shared base entity like movie-mmo shared/domain.
- One controller per resource (CategoryController, BrandController, ProductController ...), thin, same method pattern as movie-mmo AdminCategoryController (get, list, create, put, patch, delete) returning ApiResponse/PaginationResponse; keep this project's required routes (GET /all, paginated GET, GET {id}, POST, PUT, PATCH, DELETE).
- Remove the flat classes (Routes, Playground, Keys, Practice, Media, Limits, Samples, Replies, Contract, Management...) by moving logic into feature packages: sandbox, apikeys, auth, users, roles, quotas, media, ecommerce (catalog, cart, order, payment, wishlist, review, address, coupon, banner, dashboard), movie (movies, genres, countries, people, watch, feedback, banner, dashboard), docs, management (internal only).
- Avoid copy-paste: one generic CRUD base (abstract service + specification helper) configured per resource; each resource only declares fields, filters, validation, relations. No class over ~250 lines. Clear names, no unused classes/methods/imports/files, no dead records.
- Tests mirror packages; convert existing tests to the new classes.
- Keep Flyway migrations as they are (add new versions only).
Also list in the progress file anything you could not finish.
