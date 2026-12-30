# Project instructions

Shared by all assistants (CLAUDE.md, AGENTS.md and GEMINI.md are identical: edit CLAUDE.md, copy to the others).

## Before any request
Read `.ai/PROJECT.md`, `.ai/WORKFLOW.md`, `.ai/MEMORY.md` and `.ai/standards/rules.md`; then only the standards,
skills (`.ai/skills/<name>/SKILL.md`) and references the task needs. Then `git status`, `git log -5` and `bash scripts/ai status` (workers, queue, who owns which files).
For a feature or fix of any size use `bash scripts/ai plan "<request>"`; any authorized worker (Claude, Codex, others) takes any of the five groups
in `.ai/WORKFLOW.md`. Multi-agent work and the shared queue are a standing requirement: see `.ai/WORKFLOW.md`.

## Safety rules (always)
- **Never run Java on a Windows computer**, the Windows work PC above all: no `java`, `javac`, `mvn`,
  `scripts/test-backend.sh` or backend image build, not inside Docker either. Do not touch `learning-mode/backend/target`,
  add antivirus exclusions or rewrite tests to avoid detection. Report backend tests there as NOT TESTED. On the Mac,
  Java and backend tests are allowed and routine; on any other
  computer, ask first.
- The repository is public: no passwords, keys, tokens, cookies, customer or personal data, private infrastructure or
  incident details in any file.
- Heavy jobs one at a time through `bash scripts/with-lock.sh`. Stop only processes you started. Preserve data,
  local configuration and other people's uncommitted work.
- Commit verified changes to `development` and push. No force push, no production deployment. Ask before new
  dependency versions, destructive database work or anything irreversible or paid.
- Never claim an unexecuted or partly tested item as passed; never change an expected value just to pass.
