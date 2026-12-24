#!/usr/bin/env bash
# Live status board for the Codex CLI jobs.
#   bash scripts/agent-status.sh            one snapshot
#   bash scripts/agent-status.sh --watch    refreshes every 10 s (Ctrl+C to stop)
S=/private/tmp/claude-501/s/957032087419/scratchpad/codex
export S

snap() {
  python3 - <<'PY'
import glob, json, os, re, subprocess, time

S = os.environ["S"]
G, Y, R, B, D, X = "\033[32m", "\033[33m", "\033[31m", "\033[36m", "\033[2m", "\033[0m"
W = 66

def bar(pct, width=24):
    pct = max(0.0, min(100.0, float(pct or 0)))
    n = round(width * pct / 100)
    col = G if pct < 60 else Y if pct < 85 else R
    return f"{col}{'█' * n}{D}{'░' * (width - n)}{X} {pct:5.1f}%"

def mins(ts):
    if not ts: return ""
    m = max(0, int(ts - time.time()) // 60)
    return f"resets in {m // 60}h{m % 60:02d}m"

def jobinfo(base, pat, gate):
    jl, fin, err = f"{S}/{base}.jsonl", f"{S}/{base}-final.md", f"{S}/{base}.err"
    n, last = 0, ""
    if os.path.exists(jl):
        for line in open(jl, errors="ignore"):
            try: d = json.loads(line)
            except Exception: continue
            it = d.get("item") or {}
            if it.get("type") == "command_execution" and d.get("type") == "item.completed": n += 1
            if it.get("type") == "agent_message": last = it["text"].replace("\n", " ")
    running = bool(pat) and os.path.exists(jl) and subprocess.run(["pgrep", "-f", "[c]odex exec.*" + pat], capture_output=True).returncode == 0
    errtxt = open(err, errors="ignore").read().lower() if os.path.exists(err) else ""
    limit = any(k in errtxt or k in last.lower() for k in ("usage limit", "rate limit", "out of credits", "quota", "too many requests"))
    if limit: st = f"{R}● LIMIT HIT: swap account{X}"
    elif running: st = f"{B}▶ RUNNING{X}"
    elif os.path.exists(fin) and os.path.getsize(fin) > 0: st = f"{G}✔ FINISHED{X}"
    elif not os.path.exists(jl) and gate and not os.path.exists(f"{S}/{gate}"): st = f"{Y}⏸ WAITING: lead review first{X}"
    elif not os.path.exists(jl): st = f"{Y}⏸ WAITING: queued{X}"
    else: st = f"{R}■ STOPPED: check {base}.err{X}"
    return st, n, last

print(f"{D}{'═' * W}{X}")
print(f" AI workers   {time.strftime('%H:%M:%S')}   changed files: " + subprocess.run("git status --short | wc -l", shell=True, capture_output=True, text=True).stdout.strip())
print(f"{D}{'═' * W}{X}")
def family(label, fam, note, tag="", finished=""):
    """One row per tool family: finished, running (which worker), or stopped."""
    f = "docs/" + note
    lines = [l.strip() for l in open(f, errors="ignore")] if os.path.exists(f) else []
    last = next((l for l in reversed(lines) if l), "no notes yet")
    steps = 0; tok = 0; worker = ""; err = ""
    for jl in glob.glob(S + "/../agy/agy*-" + fam + ".jsonl"):
        worker = "Gemini" if "agyG" in jl else "Claude"
        for line in open(jl, errors="ignore"):
            try: d = json.loads(line)
            except Exception: continue
            st = d.get("step_update") or {}
            if st.get("step_type") == "tool" and st.get("state") == "DONE": steps += 1
            tok += (st.get("usage") or {}).get("total_tokens", 0)
            m = re.search(r'"error":"([^"]*(?:quota|limit)[^"]*)"', line, re.I)
            if m: err = m.group(1)
    running = subprocess.run(["pgrep", "-f", "[a]gy .*docs/" + fam + "_TOOLS_BRIEF"], capture_output=True).returncode == 0
    if finished: state = f"{G}✔ FINISHED{X} {D}{finished}{X}"
    elif running: state = f"{B}▶ RUNNING{X} {D}on {worker} (Antigravity){X}"
    elif err: state = f"{R}● LIMIT HIT{X} {D}{err[:60]}{X}"
    else: state = f"{Y}■ STOPPED{X} {D}waiting to be resumed{X}"
    print(f" {label:<24} {state}")
    print(f"   {D}{steps} tool steps · {tok:,} tokens · {last[:70]}{X}")
family("XML Tools    (106)", "XML", "XML_TOOLS_CODEX_BRIEF.md", finished="built by Codex, verified")
family("YAML Tools   (146)", "YAML", "AGY_PROGRESS_YAML.md", finished="verified: 584/584 browser checks")
family("SQL Tools    (253)", "SQL", "AGY_PROGRESS_SQL.md", finished="verified: 1,004/1,012 browser checks")
family("Encoding     (263)", "ENCODING", "AGY_PROGRESS_ENCODING.md", finished="Claude agent report; lead check pending")
family("Encryption   (299)", "CRYPTO", "AGY_PROGRESS_CRYPTO.md")
family("JWT          (251)", "JWT", "AGY_PROGRESS_JWT.md")
family("UUID & ID    (280)", "UUID", "AGY_PROGRESS_UUID.md")
family("Color        (386)", "COLOR", "AGY_PROGRESS_COLOR.md")
family("API          (579)", "API", "AGY_PROGRESS_API.md")
print(f"{D}{'─' * W}{X}")

# --- accounts and limits: Antigravity (agy usage) and Codex (session file + auth) ---
import base64, re
def codex_account():
    try:
        d = json.load(open(os.path.expanduser("~/.codex/auth.json")))
        pl = json.loads(base64.urlsafe_b64decode(d["tokens"]["id_token"].split(".")[1] + "=="))
        plan = (pl.get("https://api.openai.com/auth") or {}).get("chatgpt_plan_type", "")
        return f"{pl.get('email', '?')} ({plan})"
    except Exception: return "unknown"
def agy_account():
    try:
        log = open(os.path.expanduser("~/.gemini/antigravity-cli/cli.log"), errors="ignore").read()
        m = re.findall(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}", log)
        return m[-1] if m else "unknown"
    except Exception: return "unknown"
print(f" {B}Antigravity{X}  account: {agy_account()}   model: Gemini Neon (High)")
try:
    out = subprocess.run(["agy", "usage"], capture_output=True, text=True, timeout=20).stdout
    for line in out.splitlines():
        parts = line.split("\t")
        if len(parts) >= 3 and parts[2].strip().endswith("%"):
            used = 100 - float(parts[2].strip().rstrip("%"))
            reset = parts[3].strip() if len(parts) > 3 else ""
            try:
                import datetime as _dt
                secs = (_dt.datetime.fromisoformat(reset.replace("Z", "+00:00")) - _dt.datetime.now(_dt.timezone.utc)).total_seconds()
                reset = f"resets in {int(max(secs, 0)) // 3600}h{int(max(secs, 0)) % 3600 // 60:02d}m"
            except Exception: reset = ""
            print(f" {parts[0][:20]:<20} {parts[1].replace(' Remaining', ''):<18} {bar(used, 16)} {D}{reset}{X}")
except Exception as e:
    print(f" {D}agy usage unavailable: {type(e).__name__}{X}")
print(f"{D}{'─' * W}{X}")
print(f" {B}Codex{X}        account: {codex_account()}")

files = sorted(glob.glob(os.path.expanduser("~/.codex/sessions/*/*/*/rollout-*.jsonl")), key=os.path.getmtime)
last = None
if files:
    for line in open(files[-1], errors="ignore"):
        if '"token_count"' not in line: continue
        try: p = json.loads(line).get("payload") or {}
        except Exception: continue
        if p.get("type") == "token_count" and p.get("info"): last = p
# Out of credits? Look at the newest Codex run: a failed last turn with a credits error means the account is empty.
def codex_out_of_credits():
    runs = [f for f in glob.glob(S + "/*.jsonl") if os.path.getsize(f) > 0]
    if not runs: return False
    newest = max(runs, key=os.path.getmtime)
    lasterr = ""
    for line in open(newest, errors="ignore"):
        try: d = json.loads(line)
        except Exception: continue
        if d.get("type") == "turn.failed": lasterr = json.dumps(d).lower()
        if d.get("type") in ("turn.completed", "turn.started"): lasterr = ""
    return any(k in lasterr for k in ("out of credits", "usage limit", "rate limit", "quota"))
if codex_out_of_credits():
    print(f" 5-hour limit  {bar(100)}  {R}OUT OF CREDITS{X}")
    print(f" Weekly limit  {bar(100)}  {R}OUT OF CREDITS{X}")
    print(f" {R}Codex stopped: this account has no credits left. Swap or refill, then resume (command in the chat / docs/CODEX_PROGRESS.md){X}")
elif not last:
    print(" Codex usage: no data yet")
else:
    i, r = last["info"], last.get("rate_limits") or {}
    a, b = r.get("primary") or {}, r.get("secondary") or {}
    win = i.get("model_context_window") or 1
    ctx = 100 * i["last_token_usage"]["input_tokens"] / win
    print(f" 5-hour limit  {bar(a.get('used_percent'))}  {D}{mins(a.get('resets_at'))}{X}")
    print(f" Weekly limit  {bar(b.get('used_percent'))}  {D}{mins(b.get('resets_at'))}{X}")
    print(f" Context       {bar(ctx)}  {D}{i['total_token_usage']['total_tokens']:,} tokens this session{X}")
    c = r.get("credits") or {}
    if c.get("has_credits") is False and not c.get("unlimited"): print(f" {Y}Credits: none on this account (the limits above apply){X}")
    if max(float(a.get("used_percent") or 0), float(b.get("used_percent") or 0)) >= 90: print(f" {R}!! over 90% of a limit: be ready to swap the account{X}")
print(f"{D}{'═' * W}{X}")
if os.path.exists("docs/CODEX_PROGRESS.md"): print(f" {D}Notes Codex keeps for resuming: docs/CODEX_PROGRESS.md{X}")
PY
}

if [ "$1" = "--watch" ]; then while true; do clear; snap; sleep 10; done; else snap; fi
