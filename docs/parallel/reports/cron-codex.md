# Cron engine verification handoff

The status filter selected 431 Developer Tools in the Cron Tools subcategory. All 431 are **NOT TESTED** in this run. Vitest never started. No engine fixes were made.

The [per-tool CSV](codex-cron-tools.csv) records one row per selected slug. Six new files in `shadowtools/frontend/src/tools/client/cron/__tests__` contain 383 per-tool fixtures. The other 48 tools have independent cases in the existing `k4-known-answers.test.ts`. The inventory check found exactly 431 unique slugs and zero overlap with the 80 verified A04 slugs. The TypeScript parser accepted all six new files.

The cases check selected output properties. For example, the concurrency simulator should start 48 jobs and skip 96 over a UTC day when a 25-minute job is scheduled every 10 minutes with overlap forbidden. Kubernetes generator cases parse the returned YAML and check fields at their Kubernetes API paths. Some command and reference fixtures check only an expected command or passage. Review those matches in context before assigning a verdict.

Git Bash exited during initialization with Win32 error 5 in `CreateFileMapping`. The request to run the shared-lock command outside the sandbox was rejected because the approval request failed.

From `shadowtools/frontend`, run the scoped suites under the shared lock:

```bash
bash ../../scripts/with-lock.sh codex-cron -- npx --no-install vitest run --maxWorkers=1 \
  src/tools/client/cron/__tests__/codex-cron-{1,85,169,252,331,411}.test.ts \
  src/tools/client/cron/__tests__/k4-known-answers.test.ts
```

Investigate failed assertions against the intended tool behavior and update the CSV with the observed per-tool verdicts. The reports and the six test files listed above are the only batch changes.
