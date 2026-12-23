#!/usr/bin/env bash
# Shows what the Codex CLI jobs are doing right now (XML, then YAML) and what changed in the working tree.
S=/private/tmp/claude-501/s/957032087419/scratchpad/codex
for job in xml yaml; do
  f="$S/$job.jsonl"
  [ -f "$f" ] || { echo "== $job: not started yet"; continue; }
  python3 - "$f" "$job" <<'PY'
import json, sys
n = 0; last = ""
for line in open(sys.argv[1]):
    try: d = json.loads(line)
    except Exception: continue
    it = d.get("item") or {}
    if it.get("type") == "command_execution" and d.get("type") == "item.completed": n += 1
    if it.get("type") == "agent_message": last = it["text"][:400]
print(f"== {sys.argv[2]}: {n} commands run\n   latest: {last}")
PY
done
echo; echo "== codex processes:"; ps -eo pid,etime,command | grep "[c]odex exec" | cut -c1-70
echo; echo "== changed files (uncommitted): $(git status --short | wc -l)"
for a in xml yaml; do echo "   $a files: $(git status --short | grep -ci "$a")"; done
[ -f docs/CODEX_PROGRESS.md ] && { echo; echo "== docs/CODEX_PROGRESS.md (Codex hit a limit, resume notes):"; head -20 docs/CODEX_PROGRESS.md; }
