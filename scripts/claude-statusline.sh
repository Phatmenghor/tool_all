#!/usr/bin/env bash
# Claude Code status line. Claude Code runs this and pipes a JSON description of the session to stdin.
# Two jobs:
#   1. print a short line for the status bar:  "5h 17% used · week 97% used"
#   2. save the plan limits to ~/.cache/ai-usage/claude.json so `bash scripts/ai-usage.sh` can show them.
# It only reads the usage numbers. It never stores a token, a prompt or a file name.
# Always exits 0 so it can never break the status bar.
python3 -c '
import json, os, sys, datetime as dt
try:
    d = json.load(sys.stdin)
    rl = d.get("rate_limits") or {}
    wins, out = [], []
    for key, label, short in (("five_hour", "5-hour limit", "5h"), ("seven_day", "Weekly (all models)", "week")):
        w = rl.get(key)
        if not w or w.get("used_percentage") is None:
            continue
        reset = w.get("resets_at")
        iso = dt.datetime.fromtimestamp(reset, dt.timezone.utc).isoformat() if isinstance(reset, (int, float)) else None
        used = float(w["used_percentage"])
        wins.append({"label": label, "percentUsed": used, "resetsAt": iso})
        out.append(short + " " + str(round(used)) + "% used")
    if wins:
        path = os.path.expanduser("~/.cache/ai-usage/claude.json")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        tmp = path + ".tmp"
        json.dump({"at": dt.datetime.now(dt.timezone.utc).isoformat(), "plan": "subscription", "windows": wins}, open(tmp, "w"), indent=1)
        os.replace(tmp, path)
        print(" · ".join(out))
except Exception:
    pass
' 2>/dev/null
exit 0
