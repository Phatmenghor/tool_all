#!/usr/bin/env bash
# One screen for every AI account you use: who is connected and how full each limit is.
#   bash scripts/ai-usage.sh            one snapshot
#   bash scripts/ai-usage.sh --watch    refresh every 10 seconds (Ctrl+C to stop)
# Bars show how much is LEFT: 100% = full, 0% = the limit has ended.
#
# Claude   account and plan come from ~/.claude.json, plus the tokens your local sessions used. Claude's own
#          percentages come from a snapshot file (see below) because only the Claude app can read them.
# Codex    real percentages, read from the newest Codex session file.
# Gemini   real percentages, from `agy usage` (Antigravity).
# Nothing here prints a token, password or API key.
set -u

snap() {
python3 - <<'PY'
import base64, datetime as dt, glob, json, os, re, shutil, subprocess

W = 66
R, G, Y, B, D, X = "\033[31m", "\033[32m", "\033[33m", "\033[1m", "\033[2m", "\033[0m"
now = dt.datetime.now(dt.timezone.utc)
home = os.path.expanduser("~")

def bar(left, width=24):
    """left = percent still available. 100 = full (green), 0 = limit ended (red)."""
    if left is None: return D + "·" * width + "   n/a" + X
    left = max(0.0, min(100.0, float(left)))
    n = round(width * left / 100)
    color = R if left < 10 else (Y if left < 30 else G)
    word = "ENDED" if left < 0.5 else ("LOW" if left < 10 else "")
    return f"{color}{'█' * n}{D}{'░' * (width - n)}{X} {color}{left:5.1f}%{X} {color}{word:<5}{X}"

def resets(ts):
    """'resets in 3h25m' from an epoch number or an ISO time."""
    try:
        if isinstance(ts, (int, float)): t = dt.datetime.fromtimestamp(ts, dt.timezone.utc)
        else: t = dt.datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
        s = int((t - now).total_seconds())
        if s <= 0: return "reset due"
        d, rest = divmod(s, 86400)
        return "resets in " + (f"{d}d" if d else "") + f"{rest // 3600}h{rest % 3600 // 60:02d}m"
    except Exception: return ""

def line(label, left, note=""):
    print(f" {label:<24}{bar(left)}  {D}{note}{X}")

def head(name, state):
    print(f"{D}{'─' * W}{X}")
    print(f" {B}{name}{X}   {state}")

print(f"{B} AI usage {X}{D}{dt.datetime.now().strftime('%Y-%m-%d %H:%M:%S')}   bars = what is left: 100% full, 0% ended{X}")

# ---------------------------------------------------------------- Claude
claude_email, claude_plan = "not connected", ""
try:
    o = json.load(open(f"{home}/.claude.json")).get("oauthAccount") or {}
    if o.get("emailAddress"):
        claude_email = o["emailAddress"]
        claude_plan = "subscription" if "subscription" in (o.get("billingType") or "") else (o.get("billingType") or "").replace("_", " ")
except Exception: pass
head("Claude", f"{G}● connected{X}  {claude_email}  {D}{claude_plan}{X}" if claude_email != "not connected" else f"{R}● not connected{X}")

def claude_tokens():
    """Tokens from local Claude Code session logs: (last 5 hours, last 7 days). Each message counted once."""
    h5, d7 = now - dt.timedelta(hours=5), now - dt.timedelta(days=7)
    seen, t5, t7 = set(), 0, 0
    for f in glob.glob(f"{home}/.claude/projects/**/*.jsonl", recursive=True):
        try:
            if dt.datetime.fromtimestamp(os.path.getmtime(f), dt.timezone.utc) < d7: continue
            for ln in open(f, errors="ignore"):
                if '"usage"' not in ln: continue
                try: d = json.loads(ln)
                except Exception: continue
                m = d.get("message") or {}
                u = m.get("usage")
                if not u or not d.get("timestamp"): continue
                key = (m.get("id"), d.get("requestId"))
                if key != (None, None):
                    if key in seen: continue
                    seen.add(key)
                ts = dt.datetime.fromisoformat(d["timestamp"].replace("Z", "+00:00"))
                n = (u.get("input_tokens") or 0) + (u.get("output_tokens") or 0) + (u.get("cache_creation_input_tokens") or 0)
                if ts >= d7: t7 += n
                if ts >= h5: t5 += n
        except Exception: continue
    return t5, t7
try:
    a, b = claude_tokens()
    print(f" {'Tokens, last 5 hours':<24}{a:>14,}   {D}input + output + cache writes, this Mac only{X}")
    print(f" {'Tokens, last 7 days':<24}{b:>14,}")
except Exception as e:
    print(f" {D}token count unavailable: {type(e).__name__}{X}")
# Claude's own limits are only readable inside the Claude app. Whoever can read them (Claude in the app,
# or a status-line hook) saves a snapshot to ~/.cache/ai-usage/claude.json and it is shown here with its age.
try:
    sn = json.load(open(f"{home}/.cache/ai-usage/claude.json"))
    age = int((now - dt.datetime.fromisoformat(sn["at"])).total_seconds() // 60)
    for w in sn["windows"]:
        line(w["label"][:24], 100 - float(w["percentUsed"]), resets(w["resetsAt"]))
    stale = age > 15
    print(f" {Y if stale else D}Claude percentages read {age} min ago{' (old: ask Claude in the app to refresh)' if stale else ''}.{X}")
except Exception:
    print(f" {D}Claude percentages: not saved yet. Ask Claude in the app to refresh them, or open the app usage card.{X}")

# ---------------------------------------------------------------- Codex
def codex_account():
    try:
        d = json.load(open(f"{home}/.codex/auth.json"))
        pl = json.loads(base64.urlsafe_b64decode(d["tokens"]["id_token"].split(".")[1] + "=="))
        plan = (pl.get("https://api.openai.com/auth") or {}).get("chatgpt_plan_type", "")
        return pl.get("email", "?"), plan
    except Exception: return None, ""
email, plan = codex_account()
head("Codex (OpenAI)", f"{G}● connected{X}  {email}  {D}{plan}{X}" if email else f"{R}● not connected{X}  {D}run: codex login{X}")
last = None
for f in sorted(glob.glob(f"{home}/.codex/sessions/*/*/*/rollout-*.jsonl"), key=os.path.getmtime)[-3:]:
    for ln in open(f, errors="ignore"):
        if '"token_count"' not in ln: continue
        try: p = json.loads(ln).get("payload") or {}
        except Exception: continue
        if p.get("type") == "token_count" and p.get("info") and p.get("rate_limits"): last = p
if last:
    r = last["rate_limits"]; a, b = r.get("primary") or {}, r.get("secondary") or {}
    line("5-hour limit", 100 - float(a.get("used_percent") or 0), resets(a.get("resets_at")))
    line("Weekly limit", 100 - float(b.get("used_percent") or 0), resets(b.get("resets_at")))
    i = last["info"]; win = i.get("model_context_window") or 1
    line("Context window", 100 - 100 * i["last_token_usage"]["input_tokens"] / win, f"{i['total_token_usage']['total_tokens']:,} tokens in that session")
    c = r.get("credits") or {}
    if c.get("has_credits") is False and not c.get("unlimited"): print(f" {Y}No extra credits on this account: the limits above apply.{X}")
    if max(float(a.get("used_percent") or 0), float(b.get("used_percent") or 0)) >= 90:
        print(f" {R}!! less than 10% of a Codex limit is left: swap the account soon{X}")
    print(f" {D}Codex numbers update each time Codex runs.{X}")
else:
    print(f" {D}No Codex usage data yet: it appears after the first Codex run.{X}")

# ---------------------------------------------------------------- Gemini / Antigravity
def agy_account():
    try:
        log = open(f"{home}/.gemini/antigravity-cli/cli.log", errors="ignore").read()
        m = re.findall(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}", log)
        return m[-1] if m else None
    except Exception: return None
def nice(model, what):
    m = "Gemini" if model.startswith("Gemini") else ("Claude+GPT" if model.startswith("Claude") else model.strip()[:12])
    w = "5-hour" if "Five" in what else ("weekly" if "Weekly" in what else what)
    return f"{m} {w}"
acct = agy_account()
if not shutil.which("agy"):
    head("Gemini (Antigravity)", f"{R}● agy not installed{X}")
else:
    head("Gemini (Antigravity)", f"{G}● connected{X}  {acct or 'account unknown'}" if acct else f"{Y}● installed, account unknown{X}")
    try:
        out = subprocess.run(["agy", "usage"], capture_output=True, text=True, timeout=25).stdout
        shown = 0
        for ln in out.splitlines():
            p = ln.split("\t")
            if len(p) < 3: continue
            what = p[1].replace(" Remaining", "").strip()
            if p[2].strip().endswith("%"):
                left = float(p[2].strip().rstrip("%"))
                line(nice(p[0], what), left, resets(p[3].strip()) if len(p) > 3 else "")
            else:
                line(nice(p[0], what), None, p[2].strip())
            shown += 1
        if not shown: print(f" {D}agy usage returned nothing{X}")
    except Exception as e:
        print(f" {D}agy usage unavailable: {type(e).__name__}{X}")

print(f"{D}{'═' * W}{X}")
PY
}

if [ "${1:-}" = "--watch" ]; then
  while true; do clear; snap; sleep 10; done
else
  snap
fi
