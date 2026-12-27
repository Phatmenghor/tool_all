# Docker Tools (Developer Tools -> Docker Tools)

Subcategory `docker-tools` under `developer-tools`: **670 new tools** in 22 groups, plus 5 link entries (existing or sibling-family tools that are only linked, never rebuilt or moved). The owner's list is `DOCKER_TOOLS_SPEC.md`; the machine-readable plan is `docker-tools-manifest.json`; the build brief is `DOCKER_TOOLS_BRIEF.md`; test evidence is in `DOCKER_VERIFICATION.md`.

## Groups

| Group                                    | Slug                                         | New tools | Linked | Listed  |
| ---------------------------------------- | -------------------------------------------- | --------- | ------ | ------- |
| Dockerfile Tools                         | `dockerfile-tools`                           | 29        | 0      | 29      |
| Docker Compose Tools                     | `docker-compose-tools`                       | 33        | 4      | 37      |
| Docker Command Generators                | `docker-command-generators`                  | 42        | 0      | 42      |
| Docker Command Conversion                | `docker-command-conversion`                  | 16        | 0      | 16      |
| Docker Image Tools                       | `docker-image-tools`                         | 26        | 1      | 27      |
| Docker Container Tools                   | `docker-container-tools`                     | 25        | 0      | 25      |
| Docker Networking Tools                  | `docker-networking-tools`                    | 30        | 0      | 30      |
| Docker Volume & Storage Tools            | `docker-volume-and-storage-tools`            | 25        | 0      | 25      |
| Docker Environment & Configuration Tools | `docker-environment-and-configuration-tools` | 30        | 0      | 30      |
| Docker Security Tools                    | `docker-security-tools`                      | 41        | 0      | 41      |
| Docker Monitoring & Log Tools            | `docker-monitoring-and-log-tools`            | 37        | 0      | 37      |
| Docker Performance & Optimization        | `docker-performance-and-optimization`        | 23        | 0      | 23      |
| Docker Cleanup & Maintenance             | `docker-cleanup-and-maintenance`             | 25        | 0      | 25      |
| Docker Deployment & Automation           | `docker-deployment-and-automation`           | 27        | 0      | 27      |
| Docker CI/CD Tools                       | `docker-ci-cd-tools`                         | 22        | 0      | 22      |
| Docker Registry Tools                    | `docker-registry-tools`                      | 22        | 0      | 22      |
| Docker Swarm Tools                       | `docker-swarm-tools`                         | 22        | 0      | 22      |
| Application Dockerfile Generators        | `docker-application-dockerfile-generators`   | 38        | 0      | 38      |
| Docker Compose Stack Generators          | `docker-compose-stack-generators`            | 54        | 0      | 54      |
| Docker Installation & Platform Tools     | `docker-installation-and-platform-tools`     | 25        | 0      | 25      |
| Docker Troubleshooting Tools             | `docker-troubleshooting-tools`               | 28        | 0      | 28      |
| Learning & References                    | `docker-learning-and-references`             | 50        | 0      | 50      |
| **Total**                                |                                              | **670**   | **5**  | **675** |

Linked tools: `docker-compose-generator`, `docker-compose-validator`, `docker-compose-analyzer`, `docker-compose-converter`, `docker-registry-url-parser`.

## Modes

All 670 tools are `client` mode: they run entirely in the browser and nothing is uploaded or executed. They are registered as client engines (`CLIENT_SIDE`, engine code = slug). Generated Dockerfiles, Compose files, scripts and CI snippets are text for the user to review and run on their own machine. The tools never run Docker, never contact a daemon or registry and never execute user commands.

## Standards and safety rules

- Compose output follows the Compose Specification; Dockerfiles follow the Dockerfile reference; CI snippets use least-privilege permissions and no inline secrets.
- Destructive commands (prune, rm -f, volume and image removal, swarm leave --force) are generated with a warning, a listing or dry-run form first and need an explicit option.
- Tools that can carry credentials, tokens, registry logins or `.env` content are `sensitive: true` (kept out of history and share links); secrets are masked in previews.
- Hard caps: 100,000 lines and 5 MB of text, chunked work.

## Where things live

| Part                             | Path (under `shadowtools/`)                                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Typed specs, one module per area | `frontend/src/tools/client/docker/tools/*.ts`, helpers in `docker/core/*`                                                 |
| Groups (EN + KH)                 | `frontend/src/tools/client/docker/groups.ts`                                                                              |
| Official references              | `frontend/src/tools/client/docker/core/links.ts`                                                                          |
| Docs (14 sections, EN + KH)      | `frontend/src/tools/docs/docker/{index,samples,templates}.ts`, `expected-outputs.json`                                    |
| Workspace screens                | `frontend/src/workspace/screens/docker/` (`slug-sets.ts` is generated: 316 editor tools, 108 sensitive tools)             |
| Registries                       | `client/slugs.ts`, `client/index.ts`, `docs/registry.ts`, `workspace/lib/family-samples.ts`, `workspace/lib/sensitive.ts` |
| i18n error keys                  | `frontend/src/i18n/messages/parts/docker-tools-{a,b,c}.{en,kh}.json`                                                      |
| Seed                             | `backend/src/main/resources/db/migration/V74__docker_tools.sql` (generated)                                               |

## Regenerating

From `shadowtools/frontend`:

1. `node scripts/export-docker-specs.mjs` checks manifest = `groups.ts` = engines, rewrites `slug-sets.ts` and `V74__docker_tools.sql` (`--check` only verifies).
2. `node scripts/capture-docker-outputs.mjs` rewrites `src/tools/docs/docker/expected-outputs.json` (every sample is run twice and must give identical output).
3. `node scripts/generate-client-manifest.mjs` (also runs in `prebuild`).
4. `npx prettier --write` on the generated files.
