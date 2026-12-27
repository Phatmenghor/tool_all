# Docker Tools: verification

Run on the development Mac (Node, Java with Maven offline). Everything below was actually executed unless it is listed under "Not verified".

## Gates (shadowtools/frontend)

| Gate | Result |
|---|---|
| `npx tsc --noEmit` (filtered to docker, workspace, i18n, docs) | no errors |
| `npx eslint` on `client/docker`, `docs` and `workspace/screens` with `--max-warnings 0` | clean |
| `npx prettier --check` on the Docker files | clean |
| `npm run i18n:check` | passed, 4511 keys (en = kh) |
| `npx vitest run src/tools/client/cron src/tools/client/docker src/tools/docs --maxWorkers=2` | 37 files, 2533 tests passed, 0 failed |
| `docker/__tests__/contract.test.ts` (no `DOCKER_ONLY` filter) | all pass, none skipped: manifest = `groups.ts` = registered engines (670 tools, 22 groups, 5 links), bilingual specs, every `related` slug and `refs` key exists, exactly 2 samples per tool, both samples run and are deterministic, no slug in two client categories |
| `docker/__tests__/docs.test.ts` | pass: 670 docs with all sections in EN and KH, unique texts, doc fields 1-to-1 with option specs, captured outputs equal the real engine, slug sets generated correctly |
| `export-docker-specs.mjs --check` | consistent: 670 tools, 5 links, 22 groups |
| `capture-docker-outputs.mjs` | 1340 outputs (670 tools x 2), each run twice, no difference |

Workspace slug sets (generated): 316 editor tools, 108 sensitive tools.

## Backend (shadowtools/backend, `mvn -q -B -o -Dtest=...`)

| Test | Result |
|---|---|
| `DockerSeedApiTest` | 3 of 3 pass (670 tools seeded, 22 groups, EN and KH translations, 5 links) |
| `CategoryApiTest` | 19 of 19 pass (page loop raised from 50 to 200 pages: the catalog now exceeds 5000 tools) |

## Fixes made in phase 2

- Added the 11 reference keys worker B asked for (daemon-json, seccomp, apparmor, content-trust, protect-access, storage-drivers, healthcheck, trivy, grype, cosign, prometheus).
- `docker-health-check-generator` options (interval, timeout, retries, startPeriod) and the monitoring stack toggles had English-only descriptions; Khmer descriptions added.
- Documentation example code is never empty: a sample whose only key is an empty `input` now shows the option JSON (fixed 5 script generators).

## Not verified

- **Nothing was run against real Docker, Compose, Swarm, Helm, kubectl, podman, skopeo or cloud CLIs.** Generated Dockerfiles, Compose files, scripts, `daemon.json`, seccomp profiles and registry policies are checked statically (parsed, `bash -n`) only.
- **CI action versions, image tags and release asset names** in generated output were written from memory of the versions known at the time and may be newer or older than the user's.
- **The Docker CLI flag table is based on Docker 27**; older or newer engines differ. Registry policy JSON field names come from documentation. Official URLs were not fetched.
- **Stack files use `${VAR:?}` required variables:** `docker compose config` needs the `.env.example` values in an env file. `harbor-stack-generator` writes `harbor.yml` plus installer commands (Harbor generates its own Compose file).
- **No browser run yet:** `scripts/verify-docker-ui.mjs` was written and dry-checked but not executed against a running site.
- **V74 was generated and the H2 test database applies it, but it has not been applied to the Postgres dev database yet.**
- Khmer wording was not reviewed by a native speaker.

## Commands to repeat

```
cd shadowtools/frontend
node scripts/export-docker-specs.mjs --check
npx vitest run --maxWorkers=2 src/tools/client/docker
cd ../backend && mvn -q -B -o -Dtest='DockerSeedApiTest,CategoryApiTest' test
cd ../frontend && node scripts/verify-docker-ui.mjs --url http://localhost:3300
```
