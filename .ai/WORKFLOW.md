# Workflow for every request

Scale to the task: a one-line fix needs a look, the change, one check. Do not produce documents nobody will use.

1. **Context**: entry file, [MEMORY.md](MEMORY.md), `git status`, `git log -5`. Do not redo verified work.
2. **Research**: read the code that does it now; check whether it already exists (skills/research).
3. **Planning**: files to change, how it will be verified. One owner per file when several agents work.
4. **Existing component review**: [references/components.md](references/components.md), workspace parts, existing
   APIs, design tokens, translation keys. Extend the shared one; do not write a second version.
5. **Development**: smallest change following [standards](standards/code.md). English and Khmer together.
6. **Review**: read your own diff (skills/review).
7. **Testing**: targeted tests first; full checks before calling a feature done (skills/testing).
8. **Visual verification**: for UI changes, where the owner allows browser runs. Otherwise report "deferred to owner".
9. **Correction**: fix the cause and rerun. Never weaken a test or change an expected value just to pass.
10. **Cleanup**: remove what you created and no longer need; keep scratch files in `work/`.
11. **Completion**: update [MEMORY.md](MEMORY.md) (`bash scripts/checkpoint.sh done|next|running|blocker|verified`),
    run the final checks, report passed, failed, skipped, blocked and not verified as such.
