SKELETON READY
# Docker Tools progress
(Agent A: replace the first line of your section with `SKELETON A READY: <files>` once the shared parsers in core/ are published.)

## E (integration) - PHASE 1 done
Done:
- `client/docker/groups.ts`: 22 groups (EN+KH names and descriptions), tool pairs in the owner's order (670 new tools + 5 linked entries), `REUSED_EXISTING` (5), `DOCKER_SLUGS` (670), `GROUP_OF`, `dbGroupSlug` (prefix `docker-` unless present: `dockerfile-tools` becomes `docker-dockerfile-tools`).
- Skeleton `client/docker/`: `core/{spec,errors,chunk,fields}.ts` (Docker names, error keys under `dockerTools.errors`, `toEngine` passes `_signal`/`_progress`), `core/links.ts` (E-owned official reference keys: dockerfile-reference, compose-spec, compose-file, networking, volumes, engine-security, prune, swarm, login-reference, oci-*, podman, kubernetes, helm, ...; append-only: ask E for new keys), 22 stub modules in `tools/` with these export names and owners:
  - A: dockerfile.ts `dockerfileTools`, compose.ts `composeTools`, commands.ts `commandTools`, conversion.ts `conversionTools`, image.ts `imageTools`, container.ts `containerTools`, registry.ts `registryTools`, stacks.ts `stackTools`
  - B: network.ts `networkTools`, storage.ts `storageTools`, env.ts `envTools`, security.ts `securityTools`, monitoring.ts `monitoringTools`, performance.ts `performanceTools`, cleanup.ts `cleanupTools`
  - C: deployment.ts `deploymentTools`, cicd.ts `cicdTools`, swarm.ts `swarmTools`, appdockerfiles.ts `appDockerfileTools`, install.ts `installTools`, troubleshooting.ts `troubleshootingTools`, learn.ts `learnTools` (C may add learn-a.ts etc. and spread them in learn.ts)
  `index.ts` merges all into `DOCKER_TOOLS` / `DOCKER_ENGINES`. Modules keep their export name; only add entries.
- Registered `docker-tools` in `slugs.ts` (670), `client/index.ts`, `docs/registry.ts` (`DOCKER_DOCS`), `family-samples.ts`, `screens/index.ts` + `workspace/screens/docker/{index,slug-sets}.ts`, `workspace/lib/sensitive.ts`, i18n parts `docker-tools-{a,b,c}.{en,kh}.json` (A holds the 5 base error keys; B and C have empty `dockerTools.errors` to extend), both `client-manifest.json` regenerated (4580 engines).
- Docs `tools/docs/docker/{index,samples,templates}.ts` + empty `expected-outputs.json` (capture fills it).
- Scripts: `export-docker-specs.mjs` (`--check`; writes `V74__docker_tools.sql` and `slug-sets.ts`), `capture-docker-outputs.mjs`, `verify-docker-ui.mjs` (env DOCKER_TOOLS_CHROME / DOCKER_TOOLS_PLAYWRIGHT_CORE), `load-docker-ts.mjs`.
- Flyway: V73 was the last, so the Docker seed is `V74__docker_tools.sql` (generated in phase 2).
- Tests: `backend .../feature/DockerSeedApiTest.java` (needs V74; not run yet); `client/docker/__tests__/contract.test.ts` with `DOCKER_ONLY=prefix,...` (5 pass, 5 SKIPPED while the registry is empty: engines, slug-sets, specs, sample runs).
- Sensitive set: a spec with `sensitive: true` (env files, secrets, registry credentials, tokens, docker login output) is listed by the export script in `DOCKER_SENSITIVE_SLUGS` and treated as sensitive by `isSensitiveTool` (never in history or share links).
- Gates: tsc, eslint (touched dirs), prettier --check, i18n:check (4509 keys) all green.
Remaining (phase 2): add reference keys the others list, run `export-docker-specs.mjs`, `capture-docker-outputs.mjs`, docs `DOCKER_TOOLS.md` / `DOCKER_VERIFICATION.md`, docs.test.ts, `verify-docker-generated.mjs`, full gates and Spring/H2 tests.

## A (Dockerfile, Compose, commands, conversion, image, container, registry, stacks)
SKELETON A READY: core/docker-common.ts (checkText, tokenize/quote/joinCommand for bash+PowerShell+cmd, parseImageRef, parseSize/parseDuration, mask, parseJson), core/dockerfile.ts (parseDockerfile, formatDockerfile, resolveBases, pairsOf, portsOf, expandVars, shellSegments), core/dockerfile-lint.ts (lintDockerfile, lintText), core/compose.ts (parseCompose via ../yaml, applyMergeKeys, parsePort/parseVolume, dependencyGraph/findCycles/startOrder, interpolations, mergeCompose, lintCompose, stringifyCompose), core/dockerrun.ts (parseRun, runWords, runToService, runsToCompose, serviceToRun), core/cli-flags.ts (FLAG_TABLE, parseDockerWords), core/kit.ts (mk, tx/ta/bo/nu/se/pw, O, L, limit).
- Core tests: __tests__/a-core-dockerfile.test.ts, a-core-compose.test.ts (29 pass).
- Error keys added to docker-tools-a.{en,kh}.json: nullByte, unterminatedQuote, invalidJson, composeNotMapping, composeMultiDoc, composeTooDeep, invalidDockerfile, badInput, tooManyItems.
- Note: compose parsing inherits the YAML family limits (200,000 characters, 2,000 entries per collection).
DONE (tested): dockerfile 29 (dockerfile.ts, dockerfile-more.ts, dockerignore.ts), compose 33 (compose.ts, compose-gen.ts; a-compose.test.ts 48 pass), commands 42 (commands.ts, commands-more.ts, core/cmdgen.ts; a-commands.test.ts 15 pass), core/convert.ts written.
DONE (tested): conversion 16 (a-conversion.test.ts 12 pass), image 26 (image.ts, image-more.ts, core/imagedata.ts; a-image.test.ts 14 pass).
DONE (tested): container 25 (a-container.test.ts 8), registry 22 (a-registry.test.ts 8), stacks 54 (a-stacks.test.ts 8).
A COMPLETE: 247 new tools, 193 tests in 10 files (a-*.test.ts) pass. Gates: tsc clean for my files, eslint --max-warnings 0, prettier --check, npm run i18n:check, contract.test.ts with DOCKER_ONLY=<my 247 slugs> pass.
Notes for E: (1) no new reference keys needed. (2) core/kit.ts mk() now fills declared option defaults before run(), so samples may omit options. (3) Large modules were split into <name>-pN.ts parts (original file keeps its exports via export *). (4) Stack files use ${VAR:?} required variables: docker compose config needs the .env.example values in an env file. (5) harbor-stack-generator writes harbor.yml plus installer commands (Harbor generates its own compose file).
Unverified: nothing was run against real Docker, Helm, kubectl, podman, skopeo or cloud CLIs; image tags in stacks are pinned to versions known when written; Docker 27 flag table may be older than the user's Docker.

## B (networking, storage, env, security, monitoring, performance, cleanup) - IN PROGRESS
Done: core/b-kit.ts (kit, shell quoting, table parser), core/b-net.ts (CIDR, ports), core/b-netspec.ts; tools/network.ts + network-more.ts (30/30, samples pass, tests in __tests__/b-samples.test.ts; B_ONLY=network env filters).
Remaining: storage 25, env 30, security 41, monitoring 37, performance 23, cleanup 25, errors i18n keys (b part), per-tool tests, gates. Compose/Dockerfile-aware tools wait for A parsers.
Reference keys wanted from E (not yet in links.ts): daemon-json (docs.docker.com/reference/cli/dockerd/), seccomp, apparmor, content-trust, protect-access (TLS), storage-drivers, healthcheck (dockerfile-reference#healthcheck is used for now).

## C (deployment, CI/CD, swarm, app Dockerfiles, install, troubleshooting, learning)
Done: core/c-kit.ts, core/c-script.ts (bash+PowerShell builder), core/c-learn.ts, i18n docker-tools-c.{en,kh}.json errors (cInvalid, cUnsupported, cEmpty, cLineTooLong, cTooMany); tools/learn.ts + learn-a/b/c/d.ts = 50 reference pages (tsc clean).
Also done: install (25) install.ts+install-more.ts, troubleshooting (28) troubleshooting.ts+troubleshooting-more.ts with core/c-diag.ts, c-rules.ts, c-rules-b.ts, c-install.ts; tests c-learn.test.ts, c-specs.test.ts (63 pass for these groups).
Also done: deployment (27) deployment.ts + deployment-more.ts + deployment-ops.ts (core/c-deploy.ts); c-specs deployment group passes.
Also done: cicd (22) cicd.ts+cicd-checks.ts (core/c-ci.ts), swarm (22) swarm.ts+swarm-more.ts (core/c-swarm.ts, c-rules-swarm.ts); specs pass.
Also done: appdockerfiles (38) appdockerfiles.ts+apps-jvm/node/other.ts (core/c-apps.ts). C COMPLETE: 212/212 tools. Tests: __tests__/c-learn, c-specs, c-apps, c-generated, c-troubleshooting, c-install = 424 passing (vitest --maxWorkers=2). Gates on my files: prettier clean, eslint --max-warnings 0 clean, tsc clean for docker/ (only cron family errors from others), i18n:check passed. Not C: contract.test fails on A's registry-tools (22 unregistered) and dockerfile-label-generator Khmer option text.
Unverified: action/image major tags in CI output, Compose/Buildx release asset names, installs per distro, Spring layertools/JarLauncher class names, official URLs not fetched, nothing run in real Docker/PowerShell/terraform/ansible (bash -n only).
Reference keys needed from E: none so far (extra official URLs are rendered from RefDef.urls).

## B progress update
- DONE and sample-tested: network 30, storage 25, env 30, security 41, cleanup 25 (141 of 211). i18n error keys bBadJson/bBadName/bBadValue/bNoData written (EN+KH).
- TODO: monitoring 37, performance 23, then tests (b-*.test.ts hostile/secret), eslint, prettier, i18n:check.
- Link keys wanted from E: daemon-json, seccomp, apparmor, content-trust, protect-access, storage-drivers, healthcheck, trivy, grype, cosign, prometheus.

## B final update (agent B)
- All 211 B tools implemented (network 30, storage 25, env 30, security 41, monitoring 37, performance 23, cleanup 25). Slugs equal the manifest groups (checked in b-quality.test.ts).
- Tests: b-samples.test.ts (21) + b-quality.test.ts (23) = 44 pass. Gates on B files: tsc clean for B, eslint --max-warnings 0 clean, prettier clean, i18n:check passes.
- Reference keys wanted from E (not yet in links.ts, tools currently use existing keys): daemon-json, seccomp, apparmor, content-trust, protect-access, storage-drivers, healthcheck, trivy, grype, cosign, prometheus.
- Fixes made on the way: related slugs pointing at non-existing slugs replaced; env converters and variable generator now mask token-shaped values and URL passwords (maskSecrets default true).
- Unverified: no real docker run; generated scripts, daemon.json, seccomp and compose output are statically parsed only; Khmer wording not reviewed by a native speaker; full contract.test.ts not run (other families incomplete).

## E phase 2 done (Docker)
Link keys added, V74 generated (316 editor / 108 sensitive), captures clean, docs.test.ts, DOCKER_TOOLS.md, DOCKER_VERIFICATION.md, gates green. See DOCKER_VERIFICATION.md.
