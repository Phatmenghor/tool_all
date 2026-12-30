# cKhDocker: Khmer-mode defects in the docker and encoding families (V037-V052)

No tool is claimed verified. Results below come from a km-locale scan of every sample output plus unit tests.

## Root-cause fix
- `learning-mode/frontend/src/tools/client/docker/core/kh-lines.ts` (new): post-processing of every Docker tool result when
  `document.documentElement.lang === "km"`, hooked once in `toEngine` (`core/spec.ts`). It translates comment lines
  (`# ...`), checklist items (`- [ ] ...`), report lines and the message strings inside structured (JSON) results, by exact
  dictionary or anchored regex. Unknown lines, commands, flags, image names and hex are returned unchanged; English is untouched.
- Compose stack notes (`core/stacks.ts`, `stacks-p2.ts`): 18 English-only notes now use `pick([en, km])`.
- Encoding: Zstandard frame summary labels localized (`encoding/tools/compress.ts`).

## Fixed (km output now Khmer; before: English)
Shared script and compose headers ("Generated text...", "For: ...", numbered install steps, WARNING lines, Compose
Specification section captions, .dockerignore section marker) across all generators; stack notes for haproxy, kong,
ollama, nginx, kafka, elasticsearch, kibana, prometheus, otel, jenkins, gitlab, nexus, keycloak stacks.
Checklists: docker-cis-benchmark-checklist, docker-security-hardening-checklist-generator, docker-upgrade-checklist-generator.
Validator and analyzer messages: dockerfile-port-extractor, docker-compose-port-conflict-detector (suffix), docker-image-tag-validator,
docker-image-reference-parser, docker-image-platform-validator, docker-image-base-image-analyzer, docker-container-status-analyzer,
docker-container-restart-policy-analyzer, docker-container-health-check-analyzer, docker-container-mount-inspector,
docker-registry-image-tag-viewer, docker-hub-image-reference-inspector, docker-network-configuration-validator (pool message),
docker-storage-driver-inspector, docker-environment-variable-parser/validator, docker-env-file-validator,
docker-daemon-json-validator, docker-daemon-configuration-analyzer, docker-container-security-analyzer,
docker-seccomp-profile-validator, docker-monitoring-report-generator (advice lines), docker-image-size-optimization-advisor,
docker-performance-report-generator (findings and Fix lines), docker-swarm-stack-validator, docker-windows-setup-guide-generator,
docker-offline-installation-guide-generator, docker-tmpfs-mount-generator and docker-security-best-practices (inline comments),
zstandard-compressor-decompressor (frame summary), http-content-encoding-inspector message.

## Remaining English, and why
- Long tail of per-tool generated-file comments (about 1000 distinct lines, e.g. Dockerfile stage comments, pipeline YAML
  comments, `# Volume pgdata`): generated-file code comments may stay English per the brief. Only the shared and highest-frequency
  ones were translated.
- Sample data the user supplies (Hello World, Compression makes data smaller, docker info lines in troubleshooting report,
  "first file/a" labels, "bad net"), NATO words, command/URL lines, `[high]`/`info`/`warning` severity tokens and message ids
  (noMultiStage, secretInFile): code tokens, kept.
- Encoding family: the scan found no other English prose in km output (only the Zstandard labels, now fixed).
- Not verified here: phone/tablet layout items ("Run below viewport", truncated titles, table overflow) are shared UI issues.
- Not covered by a dictionary: any message string not in `kh-lines.ts`; a new tool message stays English until added.

## Tests
- New `docker/__tests__/kh-lines.test.ts` (km Khmer present and English gone for CIS checklist, env validator, daemon, swarm,
  windows guide, shared comments, stack notes; English unchanged) and a Zstandard test appended to
  `encoding/__tests__/unicode-detector-locale.test.ts`.
- `npx vitest run src/tools/client/docker src/tools/client/encoding`: all docker tests and all encoding tests passed before the
  last encoding test edit (2234 passed); the edited zstd test was re-run separately (see lead's merge check). tsc: no errors in these dirs.
- English expected-output JSON unchanged, so no capture script was run.

## Recapture (Khmer result views)
All docker slugs listed under Fixed, plus every docker generator with a shared header (the 112 compose/stack generators and the
install, cleanup, registry, CI/CD and swarm families); encoding: zstandard-compressor-decompressor, http-content-encoding-inspector.
