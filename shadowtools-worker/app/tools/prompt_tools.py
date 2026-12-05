"""Category 37: AI & Prompt Engineering Tools (cat_prompt). 16 tools on the standard library only (json, csv, re, difflib).
Fully offline: nothing here calls a model or any service. Token counts are estimates from text statistics, not the output of a real tokenizer."""
from __future__ import annotations

import csv
import difflib
import io
import json
import math
import re
from collections import Counter, OrderedDict

from . import xkit
from .xkit import area, binary, boolean, err, lines_of, num, rep, sel, text, tool

CAT = "prompt"
xkit.group_limits(CAT, {
    "estimate": "Paste up to 200,000 characters. Token counts are estimates (usually within about 15 to 25 percent) because every model has its own tokenizer. Nothing is sent to any AI service.",
    "build": "Paste up to 200,000 characters or 1,000 rows. The result is text or JSON for you to copy. Nothing is sent to any AI service and nothing is stored.",
    "check": "Paste up to 200,000 characters. Checks are rule-based and offline, so use the real provider tools for a final test. Nothing is stored.",
})
WINDOWS = [("8k", 8192), ("32k", 32768), ("128k", 128000), ("200k", 200000), ("1M", 1000000)]
_CODE_CH = re.compile(r"[{}\[\]();=<>/\\|&*_#$]")


def tokens(s: str, kind: str = "auto") -> int:
    """Estimate tokens. prose ~ 4 chars or 1.3 per word, code ~ 3 chars, non-Latin scripts ~ 1 per character."""
    if not s:
        return 0
    non = sum(1 for c in s if ord(c) > 0x2FF and not c.isspace())
    asc = len(s) - non
    words = len(re.findall(r"[A-Za-z0-9']+", s))
    if kind == "auto":
        kind = "code" if asc and len(_CODE_CH.findall(s)) / max(1, asc) > 0.06 else "prose"
    if kind == "code":
        t = asc / 3.0
    else:
        t = max(asc / 4.0, words * 1.3 + len(re.findall(r"[^\w\s]", s)) * 0.5)
    return int(math.ceil(t + non * 1.0)) if t + non else 0


def _need(s, label="The text"):
    if not str(s).strip():
        raise err("EMPTY_INPUT", f"{label} is empty. Paste some text.")
    return s


def _json(s, label="The JSON"):
    try:
        return json.loads(s)
    except (ValueError, RecursionError) as e:
        raise err("INVALID_JSON", f"{label} is not valid JSON: {str(e)[:80]}") from None


def _pct(a, b):
    return round(100 * a / b, 2) if b else 0.0


# ------------------------------------------------------------------ 1
@tool(CAT, "llm-token-context-window-estimator", "estimate", "LLM Token & Context Window Estimator", "ឧបករណ៍ប៉ាន់ស្មាន Token និង Context Window របស់ LLM",
      "Estimate the token count of any text (prose, code or non-Latin script) and see what share of 8k, 32k, 128k, 200k and 1M context windows it uses, with room left for the reply.",
      "ប៉ាន់ស្មានចំនួន token នៃអត្ថបទណាមួយ (សរសេរធម្មតា កូដ ឬអក្សរមិនមែនឡាតាំង) ហើយមើលភាគរយដែលវាប្រើនៃ context window 8k 32k 128k 200k និង 1M ជាមួយកន្លែងទំនេរសម្រាប់ចម្លើយ។",
      [area("text", "Text to measure", "You are a helpful assistant. Summarize the following report in five bullet points.\n\ndef add(a, b):\n    return a + b\n"), sel("kind", "Text type", "auto", [("auto", "Detect automatically"), ("prose", "Prose or chat"), ("code", "Source code")]), num("reserve", "Tokens to keep free for the reply", 1000, 0, 1000000)])
def llm_token_context_window_estimator(p, files_in, limits):
    s = _need(p["text"])
    t = tokens(s, p["kind"])
    rows = [{"window": n, "size": c, "usedPct": _pct(t, c), "withReplyPct": _pct(t + p["reserve"], c), "fits": "yes" if t + p["reserve"] <= c else "no"} for n, c in WINDOWS]
    fit = next((r["window"] for r in rows if r["fits"] == "yes"), "none")
    return rep(p, {"answer": f"About {t:,} tokens; smallest window that fits: {fit}", "estimatedTokens": t, "lowEstimate": int(t * 0.85), "highEstimate": int(math.ceil(t * 1.25)), "characters": len(s), "words": len(s.split()), "lines": s.count("\n") + 1, "smallestFittingWindow": fit, "windows": rows, "note": "This is a statistical estimate. For exact counts use the model's own tokenizer."}, limits)


# ------------------------------------------------------------------ 2
@tool(CAT, "prompt-template-variable-expander", "build", "Prompt Template Variable Expander", "ឧបករណ៍ពង្រីកគំរូ Prompt ជាមួយអថេរ",
      "Fill a prompt template that has double-brace variables from every row of a CSV or JSON list and get one ready-to-run prompt per row, as a list or a JSONL download.",
      "បំពេញគំរូ prompt ដែលមានអថេរក្នុងវង់ក្រចកពីរ ពីគ្រប់ជួរនៃ CSV ឬបញ្ជី JSON ហើយទទួលបាន prompt មួយក្នុងមួយជួរ ជាបញ្ជី ឬ JSONL សម្រាប់ទាញយក។",
      [area("template", "Template (put each variable in double curly braces)", "Write a {{tone}} product description for {{product}} in {{words}} words."), sel("format", "Data format", "csv", [("csv", "CSV (first row = column names)"), ("json", "JSON list of objects")]), area("data", "Data rows", "product,tone,words\nLED desk lamp,friendly,40\nSteel water bottle,professional,60"),
       sel("missing", "If a variable has no value", "error", [("error", "Stop with an error"), ("keep", "Leave {{name}} as is"), ("blank", "Replace with nothing")]), sel("output", "Result", "report", [("report", "List of prompts"), ("jsonl", "Download JSONL")])])
def prompt_template_variable_expander(p, files_in, limits):
    tpl = _need(p["template"], "The template")
    names = list(OrderedDict.fromkeys(re.findall(r"\{\{\s*([\w.-]+)\s*\}\}", tpl)))
    if not names:
        raise err("NO_VARIABLES", "The template has no {{variable}} placeholders.")
    if p["format"] == "json":
        rows = _json(p["data"], "The data")
        if not isinstance(rows, list) or not all(isinstance(r, dict) for r in rows):
            raise err("INVALID_JSON", "The data must be a JSON list of objects.")
    else:
        rows = list(csv.DictReader(io.StringIO(p["data"].strip())))
    if not rows:
        raise err("EMPTY_INPUT", "There are no data rows.")
    if len(rows) > 1000:
        raise err("TOO_MANY_LINES", "Use at most 1,000 rows.")
    out = []
    for i, r in enumerate(rows, 1):
        def sub(m):
            k = m.group(1)
            v = r.get(k)
            if v is None or v == "":
                if p["missing"] == "error":
                    raise err("MISSING_VARIABLE", f"Row {i} has no value for '{k}'.")
                return "" if p["missing"] == "blank" else m.group(0)
            return str(v)
        out.append(re.sub(r"\{\{\s*([\w.-]+)\s*\}\}", sub, tpl))
    if p["output"] == "jsonl":
        return binary(p, ("\n".join(json.dumps({"prompt": x}, ensure_ascii=False) for x in out) + "\n").encode("utf-8"), "prompts.jsonl", "application/x-ndjson", limits, {"answer": f"{len(out)} prompts"})
    return rep(p, {"answer": f"{len(out)} prompt(s) from {len(names)} variable(s)", "variables": ", ".join(names), "count": len(out), "totalEstimatedTokens": sum(tokens(x) for x in out), "prompts": [{"row": i, "prompt": x} for i, x in enumerate(out, 1)]}, limits)


# ------------------------------------------------------------------ 3
JSONL_FILE = xkit.files_spec("JSONL file (or paste below)", [".jsonl", ".json", ".txt"], 0, 1, None)


@tool(CAT, "finetuning-jsonl-validator-counter", "check", "Fine-tuning JSONL Validator & Counter", "ឧបករណ៍ផ្ទៀងផ្ទាត់ និងរាប់ JSONL សម្រាប់ Fine-tuning",
      "Check a chat-format .jsonl training file line by line: valid JSON, a messages list, allowed roles, empty turns and a final assistant reply. Counts examples and estimates tokens.",
      "ពិនិត្យឯកសារ .jsonl ទម្រង់ chat ជាបន្ទាត់ៗ៖ JSON ត្រឹមត្រូវ បញ្ជី messages តួនាទីអនុញ្ញាត វេនទទេ និងចម្លើយចុងក្រោយរបស់ assistant។ រាប់ឧទាហរណ៍ និងប៉ាន់ស្មាន token។",
      [area("jsonl", "JSONL text (or upload a file)", '{"messages":[{"role":"system","content":"You are concise."},{"role":"user","content":"Hi"},{"role":"assistant","content":"Hello!"}]}\n{"messages":[{"role":"user","content":"Capital of France?"},{"role":"assistant","content":"Paris."}]}\n{"system":"Be brief.","messages":[{"role":"user","content":"2+2?"},{"role":"assistant","content":"4"}]}', required=False), num("min_examples", "Minimum examples you expect", 0, 0, 100000)], JSONL_FILE)
def finetuning_jsonl_validator_counter(p, files_in, limits):
    raw = files_in[0][1].decode("utf-8", "replace") if files_in else p["jsonl"]
    _need(raw, "The JSONL")
    lines = [(i, ln) for i, ln in enumerate(raw.splitlines(), 1) if ln.strip()]
    if len(lines) > 20000:
        raise err("TOO_MANY_LINES", "Use at most 20,000 lines.")
    issues, ok, tot, roles = [], 0, 0, Counter()
    for i, ln in lines:
        try:
            o = json.loads(ln)
        except ValueError:
            issues.append({"line": i, "problem": "Not valid JSON"})
            continue
        msgs = o.get("messages") if isinstance(o, dict) else None
        if not isinstance(msgs, list) or not msgs:
            issues.append({"line": i, "problem": "Needs a non-empty 'messages' list"})
            continue
        bad, t = False, 0
        if isinstance(o.get("system"), str):
            t += tokens(o["system"])
        for j, m in enumerate(msgs, 1):
            r, c = (m.get("role"), m.get("content")) if isinstance(m, dict) else (None, None)
            if r not in ("system", "user", "assistant", "tool", "developer"):
                issues.append({"line": i, "problem": f"Message {j} has role '{str(r)[:15]}' (use system, user, assistant, tool)"})
                bad = True
                continue
            roles[r] += 1
            if isinstance(c, list):
                c = " ".join(b.get("text", "") for b in c if isinstance(b, dict))
            if not isinstance(c, str) and not (r == "assistant" and isinstance(m.get("tool_calls"), list)):
                issues.append({"line": i, "problem": f"Message {j} content must be text"})
                bad = True
            elif isinstance(c, str):
                if not c.strip() and not m.get("tool_calls"):
                    issues.append({"line": i, "problem": f"Message {j} ({r}) is empty"})
                    bad = True
                t += tokens(c) + 4
        if msgs and isinstance(msgs[-1], dict) and msgs[-1].get("role") != "assistant":
            issues.append({"line": i, "problem": "The last message should be from the assistant"})
            bad = True
        if not any(isinstance(m, dict) and m.get("role") == "user" for m in msgs):
            issues.append({"line": i, "problem": "No user message"})
            bad = True
        if not bad:
            ok += 1
        tot += t
    if len(lines) < p["min_examples"]:
        issues.append({"line": 0, "problem": f"Only {len(lines)} examples; you expected at least {p['min_examples']}"})
    return rep(p, {"answer": f"{ok} of {len(lines)} examples are valid; about {tot:,} tokens", "examples": len(lines), "valid": ok, "invalid": len(lines) - ok, "estimatedTotalTokens": tot, "avgTokensPerExample": round(tot / len(lines)) if lines else 0, "roleCounts": ", ".join(f"{k}={v}" for k, v in roles.items()), "issueCount": len(issues), "issues": issues[:200]}, limits)


# ------------------------------------------------------------------ 4
def _content_text(c):
    if isinstance(c, list):
        return "\n".join(b.get("text", "") for b in c if isinstance(b, dict) and b.get("type", "text") == "text")
    return str(c if c is not None else "")


@tool(CAT, "chat-transcript-json-markdown-converter", "build", "Chat Transcript JSON ⇄ Markdown Converter", "ឧបករណ៍បំលែងប្រតិចារិកជជែក JSON ⇄ Markdown",
      "Convert a chat log between JSON (OpenAI or Anthropic message style) and readable Markdown with System, User and Assistant headings, in either direction.",
      "បំលែងកំណត់ត្រាជជែករវាង JSON (ទម្រង់សារ OpenAI ឬ Anthropic) និង Markdown ងាយអានជាមួយចំណងជើង System User និង Assistant ក្នុងទិសដៅណាមួយ។",
      [sel("direction", "Convert", "json_to_md", [("json_to_md", "JSON to Markdown"), ("md_to_json", "Markdown to JSON")]), sel("style", "JSON style", "chat", [("chat", "Messages list with a system message (OpenAI style)"), ("claude", "system field plus messages (Anthropic style)")]),
       area("data", "Input", '{"messages":[{"role":"system","content":"You are helpful."},{"role":"user","content":"Hello"},{"role":"assistant","content":"Hi! How can I help?"}]}')])
def chat_transcript_json_markdown_converter(p, files_in, limits):
    d = _need(p["data"])
    names = {"system": "System", "user": "User", "assistant": "Assistant", "tool": "Tool", "developer": "Developer"}
    if p["direction"] == "json_to_md":
        o = _json(d)
        msgs = o.get("messages") if isinstance(o, dict) else o
        if not isinstance(msgs, list) or not msgs:
            raise err("INVALID_JSON", "Expected a list of messages or an object with a 'messages' list.")
        parts = []
        if isinstance(o, dict) and o.get("system"):
            parts.append("### System\n\n" + _content_text(o["system"]).strip())
        for m in msgs:
            if not isinstance(m, dict) or "role" not in m:
                raise err("INVALID_JSON", "Each message needs a 'role' and 'content'.")
            parts.append(f"### {names.get(m['role'], str(m['role']).title())}\n\n{_content_text(m.get('content')).strip()}")
        md = "\n\n".join(parts) + "\n"
        return rep(p, {"answer": f"{len(parts)} message(s) converted to Markdown", "markdown": md, "estimatedTokens": tokens(md)}, limits)
    pieces = re.split(r"(?m)^#{1,4}\s*(System|User|Assistant|Tool|Developer|Human|AI)\s*:?\s*$", d)
    if len(pieces) < 3:
        raise err("INVALID_MARKDOWN", "No '### User' or '### Assistant' headings were found.")
    alias = {"human": "user", "ai": "assistant"}
    msgs = []
    for k in range(1, len(pieces) - 1, 2):
        r = pieces[k].lower()
        msgs.append({"role": alias.get(r, r), "content": pieces[k + 1].strip()})
    if p["style"] == "claude":
        sysm = "\n\n".join(m["content"] for m in msgs if m["role"] == "system")
        body = {"system": sysm, "messages": [m for m in msgs if m["role"] != "system"]} if sysm else {"messages": msgs}
    else:
        body = {"messages": msgs}
    return rep(p, {"answer": f"{len(msgs)} message(s) converted to JSON", "json": json.dumps(body, ensure_ascii=False, indent=2), "messageCount": len(msgs)}, limits)


# ------------------------------------------------------------------ 5
@tool(CAT, "llm-api-cost-throughput-calculator", "estimate", "LLM API Cost & Throughput Calculator", "ឧបករណ៍គណនាថ្លៃ និង Throughput របស់ LLM API",
      "Enter tokens per call, calls per day and your model's price per million tokens to get the daily, monthly and yearly cost, with prompt caching savings and time per call.",
      "បញ្ចូល token ក្នុងមួយការហៅ ចំនួនការហៅក្នុងមួយថ្ងៃ និងតម្លៃម៉ូដែលក្នុង 1 លាន token ដើម្បីទទួលបានថ្លៃប្រចាំថ្ងៃ ខែ និងឆ្នាំ ជាមួយការសន្សំ caching និងពេលវេលាក្នុងមួយការហៅ។",
      [num("in_tokens", "Input tokens per call", 2000, 0, 10000000), num("out_tokens", "Output tokens per call", 500, 0, 10000000), num("calls", "Calls per day", 5000, 0, 1000000000), num("in_price", "Input price per 1M tokens", 3.0, 0, 100000), num("out_price", "Output price per 1M tokens", 15.0, 0, 100000),
       num("cached_pct", "Share of input served from cache (%)", 0, 0, 100), num("cache_price", "Cached input price per 1M tokens", 0.3, 0, 100000), num("speed", "Output speed (tokens per second)", 60.0, 1, 100000), num("batch_disc", "Batch discount (%)", 0, 0, 90), text("currency", "Currency symbol", "$", "$", "$")])
def llm_api_cost_throughput_calculator(p, files_in, limits):
    ci = p["in_tokens"] * (1 - p["cached_pct"] / 100) * p["in_price"] / 1e6 + p["in_tokens"] * p["cached_pct"] / 100 * p["cache_price"] / 1e6
    co = p["out_tokens"] * p["out_price"] / 1e6
    one = (ci + co) * (1 - p["batch_disc"] / 100)
    day = one * p["calls"]
    nocache = (p["in_tokens"] * p["in_price"] / 1e6 + co) * (1 - p["batch_disc"] / 100) * p["calls"]
    c = p["currency"]
    return rep(p, {"answer": f"{c}{day:,.2f} per day, {c}{day * 30:,.2f} per month", "costPerCall": round(one, 6), "costPerDay": round(day, 2), "costPerMonth30": round(day * 30, 2), "costPerYear": round(day * 365, 2), "cacheSavingPerMonth": round((nocache - day) * 30, 2), "inputTokensPerDay": int(p["in_tokens"] * p["calls"]), "outputTokensPerDay": int(p["out_tokens"] * p["calls"]),
                   "secondsPerCall": round(p["out_tokens"] / p["speed"], 1), "callsPerSecondAverage": round(p["calls"] / 86400, 3), "parallelCallsNeededAtAverage": math.ceil(p["calls"] / 86400 * p["out_tokens"] / p["speed"]), "outputShareOfCostPct": round(100 * co / (ci + co), 1) if (ci + co) else 0, "note": "Prices change often. Enter the current price from your provider's pricing page."}, limits)


# ------------------------------------------------------------------ 6
_FMT = [("date-time", re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?$")), ("date", re.compile(r"^\d{4}-\d{2}-\d{2}$")), ("email", re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")), ("uri", re.compile(r"^https?://\S+$")), ("uuid", re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"))]


def _infer(v, o):
    if v is None:
        return {"type": "null"}
    if isinstance(v, bool):
        return {"type": "boolean"}
    if isinstance(v, int):
        return {"type": "integer"}
    if isinstance(v, float):
        return {"type": "number"}
    if isinstance(v, str):
        d = {"type": "string"}
        if o["formats"]:
            for n, rx in _FMT:
                if rx.match(v):
                    d["format"] = n
                    break
        return d
    if isinstance(v, list):
        items = [_infer(x, o) for x in v]
        d = {"type": "array"}
        if items:
            d["items"] = _merge(items, o)
        else:
            d["items"] = {}
        return d
    d = {"type": "object", "properties": {k: _infer(x, o) for k, x in v.items()}}
    d["required"] = list(v.keys()) if o["strict"] else [k for k, x in v.items() if x is not None]
    if o["strict"]:
        d["additionalProperties"] = False
    return d


def _merge(items, o):
    first = items[0]
    types = {i["type"] for i in items}
    if types <= {"integer", "number"}:
        return {"type": "number"} if "number" in types else first
    if len(types) == 1 and first["type"] == "object":
        props, count = OrderedDict(), Counter()
        for it in items:
            for k, s in it["properties"].items():
                props[k] = s if k not in props else _merge([props[k], s], o)
                count[k] += 1
        if o["strict"]:
            for k in props:
                if count[k] != len(items):
                    props[k] = {"anyOf": [props[k], {"type": "null"}]}
        d = {"type": "object", "properties": dict(props), "required": [k for k in props if count[k] == len(items)] if not o["strict"] else list(props)}
        if o["strict"]:
            d["additionalProperties"] = False
        return d
    if len(types) == 1:
        return first
    return {"anyOf": [dict(t) for t in OrderedDict((json.dumps(i, sort_keys=True), i) for i in items).values()]}


@tool(CAT, "structured-output-json-schema-builder", "build", "Structured Output JSON Schema Builder", "ឧបករណ៍បង្កើត JSON Schema សម្រាប់ Structured Output",
      "Turn a sample JSON object into a JSON Schema. Strict mode sets additionalProperties to false and makes every field required, as structured-output APIs expect.",
      "បំលែងគំរូ JSON ទៅជា JSON Schema។ របៀបតឹងរឹងកំណត់ additionalProperties ជា false និងធ្វើឱ្យគ្រប់វាលចាំបាច់ ដូច API structured output ត្រូវការ។",
      [area("sample", "Sample JSON", '{"name":"Dara","age":31,"email":"dara@example.com","active":true,"tags":["a","b"],"address":{"city":"Phnom Penh","zip":null},"signup":"2026-12-05T10:00:00Z"}'), boolean("strict", "Strict (additionalProperties: false, all fields required)", True), boolean("formats", "Detect formats (date-time, email, uri, uuid)", True),
       text("title", "Schema name", "person", "person", "person"), sel("wrap", "Wrap as", "plain", [("plain", "Plain JSON Schema"), ("response_format", "Structured-output response_format"), ("tool", "Tool definition input_schema")])])
def structured_output_json_schema_builder(p, files_in, limits):
    s = _json(p["sample"], "The sample")
    if not isinstance(s, (dict, list)):
        raise err("INVALID_JSON", "The sample must be a JSON object or list.")
    o = {"strict": p["strict"], "formats": p["formats"]}
    sch = _infer(s, o)
    if sch["type"] == "array":
        sch = {"type": "object", "properties": {"items": sch}, "required": ["items"], **({"additionalProperties": False} if p["strict"] else {})}
    name = re.sub(r"[^A-Za-z0-9_-]", "_", p["title"].strip() or "schema")[:64]
    if p["wrap"] == "response_format":
        out = {"type": "json_schema", "json_schema": {"name": name, "strict": p["strict"], "schema": sch}}
    elif p["wrap"] == "tool":
        out = {"name": name, "description": f"Return a {name} object.", "input_schema": sch}
    else:
        out = {"$schema": "https://json-schema.org/draft/2020-12/schema", "title": name, **sch}
    txt = json.dumps(out, ensure_ascii=False, indent=2)
    return rep(p, {"answer": f"Schema with {len(sch.get('properties', {}))} top-level field(s)", "schema": txt, "topLevelFields": len(sch.get("properties", {})), "note": "A sample cannot show optional fields or all values. Add enums and descriptions by hand. Null values become nullable only in strict mode."}, limits)


# ------------------------------------------------------------------ 7
@tool(CAT, "xml-tag-prompt-wrapper", "build", "XML Tag Prompt Wrapper", "ឧបករណ៍រុំ Prompt ជាមួយស្លាក XML",
      "Wrap instructions, context, examples and the user query in clean XML tags so a model can tell each part apart. Choose the tag names and the order.",
      "រុំការណែនាំ បរិបទ ឧទាហរណ៍ និងសំណួរអ្នកប្រើក្នុងស្លាក XML ស្អាត ដើម្បីឱ្យម៉ូដែលញែកផ្នែកនីមួយៗបាន។ ជ្រើសឈ្មោះស្លាក និងលំដាប់។",
      [area("instructions", "Instructions", "Answer in two sentences. Use a friendly tone.", required=False), area("context", "Context or documents", "Shadow Tools is a free set of online file and developer tools.", required=False), area("examples", "Examples (separate examples with a line containing only ---)", "Q: What is it?\nA: A tool site.\n---\nQ: Is it free?\nA: Yes.", required=False),
       area("query", "User query", "What can I do with it?", required=False), sel("order", "Order", "ice_q", [("ice_q", "Instructions, context, examples, query"), ("ctx_first", "Context first, then instructions, examples, query"), ("q_last", "Everything, with the query last (long-context style)")]), text("tags", "Tag names (instructions, context, examples, query)", "instructions, context, examples, query", "instructions, context, examples, query", "instructions, context, examples, query"), boolean("numbered", "Number the examples (<example index=1>)", True)])
def xml_tag_prompt_wrapper(p, files_in, limits):
    tg = [x.strip() for x in p["tags"].split(",")]
    if len(tg) != 4 or not all(re.fullmatch(r"[A-Za-z_][\w.-]*", x) for x in tg):
        raise err("INVALID_TAGS", "Give four tag names separated by commas. Use letters, numbers, - or _.")
    ti, tc, te, tq = tg
    if not any(p[k].strip() for k in ("instructions", "context", "examples", "query")):
        raise err("EMPTY_INPUT", "Fill in at least one part.")
    blocks = {}
    if p["instructions"].strip():
        blocks["i"] = f"<{ti}>\n{p['instructions'].strip()}\n</{ti}>"
    if p["context"].strip():
        blocks["c"] = f"<{tc}>\n{p['context'].strip()}\n</{tc}>"
    ex = [x.strip() for x in re.split(r"(?m)^\s*---\s*$", p["examples"]) if x.strip()]
    if ex:
        one = "example"
        blocks["e"] = f"<{te}>\n" + "\n".join(f"<{one}{' index=' + chr(34) + str(i) + chr(34) if p['numbered'] else ''}>\n{x}\n</{one}>" for i, x in enumerate(ex, 1)) + f"\n</{te}>"
    if p["query"].strip():
        blocks["q"] = f"<{tq}>\n{p['query'].strip()}\n</{tq}>"
    order = ["c", "i", "e", "q"] if p["order"] == "ctx_first" else ["i", "c", "e", "q"]
    out = "\n\n".join(blocks[k] for k in order if k in blocks)
    warn = [f"Your text contains </{t}>, which would end the tag early." for t in tg if any(f"</{t}>" in p[k] for k in ("instructions", "context", "examples", "query"))]
    return rep(p, {"answer": f"{len(blocks)} tagged block(s), about {tokens(out)} tokens", "prompt": out, "estimatedTokens": tokens(out), "exampleCount": len(ex), "warnings": "\n".join(warn) or "(none)"}, limits)


# ------------------------------------------------------------------ 8
def _sentences(s):
    return [x.strip() for x in re.split(r"(?<=[.!?។])\s+|\n+", s) if x.strip()]


@tool(CAT, "rag-text-chunker-preview", "build", "RAG Text Chunker Preview", "ឧបករណ៍មើលជាមុនការបំបែកអត្ថបទសម្រាប់ RAG",
      "Split long text into fixed-size, sentence or paragraph chunks with a chosen size and overlap (in tokens or characters) and preview every chunk before you embed it.",
      "បំបែកអត្ថបទវែងជាបំណែកទំហំថេរ ប្រយោគ ឬកថាខណ្ឌ ជាមួយទំហំ និងការត្រួតគ្នាតាមតម្រូវ (token ឬតួអក្សរ) ហើយមើលជាមុនគ្រប់បំណែកមុនបង្កប់។",
      [area("text", "Text to split", "Retrieval-augmented generation finds relevant passages first. Then a model answers using them.\n\nChunk size matters. Too small and context is lost. Too large and search gets noisy.\n\nOverlap keeps sentences from being cut off at the edges. It costs a little extra storage."), sel("strategy", "Split by", "sentence", [("fixed", "Fixed size"), ("sentence", "Sentences"), ("paragraph", "Paragraphs")]), sel("unit", "Size unit", "tokens", [("tokens", "Estimated tokens"), ("chars", "Characters")]),
       num("size", "Chunk size", 40, 5, 20000), num("overlap", "Overlap", 10, 0, 10000), num("preview", "Characters to preview per chunk", 80, 20, 2000)])
def rag_text_chunker_preview(p, files_in, limits):
    s = _need(p["text"]).replace("\r\n", "\n")
    size, ov = p["size"], p["overlap"]
    if ov >= size:
        raise err("INVALID_OVERLAP", "Overlap must be smaller than the chunk size.")
    cost = (lambda x: tokens(x)) if p["unit"] == "tokens" else len
    chunks = []
    if p["strategy"] == "fixed":
        cs = size * 4 if p["unit"] == "tokens" else size
        co = ov * 4 if p["unit"] == "tokens" else ov
        i = 0
        while i < len(s):
            chunks.append(s[i:i + cs])
            if i + cs >= len(s):
                break
            i += cs - co
    else:
        segs = [x.strip() for x in re.split(r"\n\s*\n", s) if x.strip()] if p["strategy"] == "paragraph" else _sentences(s)
        cur, curc = [], 0
        for sg in segs:
            c = cost(sg)
            if cur and curc + c > size:
                chunks.append(" ".join(cur))
                keep, kc = [], 0
                for x in reversed(cur):
                    if kc + cost(x) > ov:
                        break
                    keep.insert(0, x)
                    kc += cost(x)
                cur, curc = keep, kc
            cur.append(sg)
            curc += c
        if cur:
            chunks.append(" ".join(cur))
    if len(chunks) > 5000:
        raise err("TOO_MANY_LINES", "That makes more than 5,000 chunks. Use a larger size.")
    rows = [{"chunk": i, "tokens": tokens(c), "chars": len(c), "preview": (c[:p["preview"]] + ("..." if len(c) > p["preview"] else "")).replace("\n", " ")} for i, c in enumerate(chunks, 1)]
    return rep(p, {"answer": f"{len(chunks)} chunk(s), average {round(sum(r['tokens'] for r in rows) / len(rows))} tokens", "chunkCount": len(chunks), "largestChunkTokens": max(r["tokens"] for r in rows), "smallestChunkTokens": min(r["tokens"] for r in rows), "totalTokensWithOverlap": sum(r["tokens"] for r in rows), "originalTokens": tokens(s), "chunks": rows, "fullText": "\n\n=====\n\n".join(chunks)}, limits)


# ------------------------------------------------------------------ 9
@tool(CAT, "prompt-ab-diff-comparator", "check", "Prompt A/B Diff Comparator", "ឧបករណ៍ប្រៀបធៀបភាពខុសគ្នា Prompt A/B",
      "Compare two versions of a prompt by line or by word. See what was added and removed, the percentage changed, and the token difference.",
      "ប្រៀបធៀប prompt ពីរកំណែតាមបន្ទាត់ ឬតាមពាក្យ។ មើលអ្វីដែលបានបន្ថែម និងលុប ភាគរយដែលផ្លាស់ប្តូរ និងភាពខុសគ្នា token។",
      [area("a", "Version A (original)", "You are a helpful assistant.\nAnswer in one paragraph.\nUse simple words."), area("b", "Version B (new)", "You are a helpful assistant.\nAnswer in two short paragraphs.\nUse simple words.\nCite your sources."), sel("mode", "Compare by", "line", [("line", "Lines"), ("word", "Words")]), boolean("ignore_ws", "Ignore extra spaces", True)])
def prompt_ab_diff_comparator(p, files_in, limits):
    a, b = p["a"], p["b"]
    if not a.strip() and not b.strip():
        raise err("EMPTY_INPUT", "Paste at least one version.")
    norm = (lambda x: re.sub(r"[ \t]+", " ", x).strip()) if p["ignore_ws"] else (lambda x: x)
    if p["mode"] == "line":
        A, B = [norm(x) for x in a.splitlines()], [norm(x) for x in b.splitlines()]
    else:
        A, B = norm(a).split(), norm(b).split()
    sm = difflib.SequenceMatcher(None, A, B, autojunk=False)
    ops, add, rem = [], 0, 0
    sep = "\n" if p["mode"] == "line" else " "
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            continue
        if i2 > i1:
            rem += i2 - i1
            ops.append({"change": "removed", "positionA": i1 + 1, "text": sep.join(A[i1:i2])[:300]})
        if j2 > j1:
            add += j2 - j1
            ops.append({"change": "added", "positionB": j1 + 1, "text": sep.join(B[j1:j2])[:300]})
    ta, tb = tokens(a), tokens(b)
    return rep(p, {"answer": f"{add} added, {rem} removed, {round(100 * (1 - sm.ratio()), 1)}% different, {tb - ta:+d} tokens", "unit": p["mode"] + "s", "added": add, "removed": rem, "similarityPct": round(100 * sm.ratio(), 1), "tokensA": ta, "tokensB": tb, "tokenDelta": tb - ta, "tokenDeltaPct": round(100 * (tb - ta) / ta, 1) if ta else 0, "changes": ops[:300], "unifiedDiff": "\n".join(difflib.unified_diff(A, B, "A", "B", lineterm="", n=1)) if p["mode"] == "line" else ""}, limits)


# ------------------------------------------------------------------ 10
def _luhn(d):
    s = 0
    for i, c in enumerate(reversed(d)):
        n = int(c)
        if i % 2:
            n = n * 2 - 9 if n > 4 else n * 2
        s += n
    return s % 10 == 0


_SCRUB = OrderedDict([
    ("private_key", ("PRIVATE_KEY", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----.*?-----END [A-Z ]*PRIVATE KEY-----", re.S))),
    ("jwt", ("JWT", re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b"))),
    ("api_key", ("API_KEY", re.compile(r"\b(?:sk-[A-Za-z0-9_-]{16,}|sk_(?:live|test)_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{30,}|glpat-[A-Za-z0-9_-]{16,})\b"))),
    ("bearer", ("TOKEN", re.compile(r"(?i)\b(bearer|token|api[_-]?key|secret|password|passwd)\b(\s*[:=]\s*|\s+)(['\"]?)([A-Za-z0-9._~+/=-]{8,})\3"))),
    ("url_cred", ("URL_CREDENTIALS", re.compile(r"(?i)\b([a-z][a-z0-9+.-]*://)([^/\s:@]+):([^/\s@]+)@"))),
    ("email", ("EMAIL", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"))),
    ("card", ("CARD", re.compile(r"\b(?:\d[ -]?){13,19}\b"))),
    ("ipv4", ("IP", re.compile(r"\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b"))),
    ("ipv6", ("IP", re.compile(r"\b(?:[0-9A-Fa-f]{1,4}:){7}[0-9A-Fa-f]{1,4}\b"))),
    ("phone", ("PHONE", re.compile(r"(?<![\w.])\+?\d{1,3}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}(?!\w)"))),
])


@tool(CAT, "prompt-pii-secret-scrubber", "check", "Prompt PII & Secret Scrubber", "ឧបករណ៍លុបព័ត៌មានផ្ទាល់ខ្លួន និងសម្ងាត់ចេញពី Prompt",
      "Redact emails, phone numbers, API keys, tokens, passwords, private keys, card numbers and IP addresses from text before you paste it into an outside AI tool. Runs fully offline.",
      "លុបអ៊ីមែល លេខទូរស័ព្ទ API key token ពាក្យសម្ងាត់ private key លេខកាត និង IP ចេញពីអត្ថបទ មុនបិទភ្ជាប់ក្នុងឧបករណ៍ AI ខាងក្រៅ។ ដំណើរការគ្មានអ៊ីនធឺណិតទាំងស្រុង។",
      [area("text", "Text to clean", "Contact dara@example.com or +855 12 345 678.\nServer 192.168.1.10 uses api_key=sk-abcdefghijklmnop1234 and password: hunter2hunter2\nCard 4111 1111 1111 1111\nDB: postgres://admin:s3cret@db.local/app"), boolean("email", "Emails", True), boolean("phone", "Phone numbers", True), boolean("api_key", "API keys and tokens", True), boolean("ip", "IP addresses", True), boolean("card", "Card numbers (checked with Luhn)", True), boolean("url_cred", "Passwords inside URLs", True),
       sel("style", "Replace with", "numbered", [("numbered", "[EMAIL_1], [EMAIL_2] (same value = same number)"), ("plain", "[EMAIL]"), ("mask", "*** (stars)")])])
def prompt_pii_secret_scrubber(p, files_in, limits):
    s = _need(p["text"])
    on = {"private_key": p["api_key"], "jwt": p["api_key"], "api_key": p["api_key"], "bearer": p["api_key"], "url_cred": p["url_cred"], "email": p["email"], "card": p["card"], "ipv4": p["ip"], "ipv6": p["ip"], "phone": p["phone"]}
    counts, seen = Counter(), {}

    def rep_for(label, val):
        counts[label] += 1
        if p["style"] == "mask":
            return "***"
        if p["style"] == "plain":
            return f"[{label}]"
        k = (label, val)
        seen.setdefault(k, sum(1 for x in seen if x[0] == label) + 1)
        return f"[{label}_{seen[k]}]"
    for key, (label, rx) in _SCRUB.items():
        if not on[key]:
            continue
        if key == "card":
            s = rx.sub(lambda m: rep_for(label, m.group(0)) if 13 <= len(re.sub(r"\D", "", m.group(0))) <= 19 and _luhn(re.sub(r"\D", "", m.group(0))) else m.group(0), s)
        elif key == "bearer":
            s = rx.sub(lambda m: f"{m.group(1)}{m.group(2)}{rep_for(label, m.group(4))}", s)
        elif key == "url_cred":
            s = rx.sub(lambda m: f"{m.group(1)}{m.group(2)}:{rep_for(label, m.group(3))}@", s)
        else:
            s = rx.sub(lambda m, l=label: rep_for(l, m.group(0)), s)
    return rep(p, {"answer": f"{sum(counts.values())} item(s) redacted", "redactedCount": sum(counts.values()), "byType": ", ".join(f"{k}={v}" for k, v in counts.items()) or "none", "cleanText": s, "note": "Pattern-based. Names, addresses and unusual secrets are NOT detected, so read the result before you paste it anywhere."}, limits)


# ------------------------------------------------------------------ 11
_JT = {"string", "number", "integer", "boolean", "array", "object", "null"}
_GT = {"STRING", "NUMBER", "INTEGER", "BOOLEAN", "ARRAY", "OBJECT"}


def _walk(sch, path, prov, issues, strict, top=False):
    if not isinstance(sch, dict):
        issues.append(("error", path, "Schema must be an object"))
        return
    t = sch.get("type")
    if t is None and not any(k in sch for k in ("anyOf", "oneOf", "allOf", "$ref", "enum")):
        issues.append(("error", path, "Missing 'type'"))
    for tt in (t if isinstance(t, list) else [t] if t else []):
        if prov == "gemini" and str(tt).upper() in _GT:
            continue
        if tt not in _JT:
            issues.append(("error", path, f"Unknown type '{tt}'"))
    if "enum" in sch and (not isinstance(sch["enum"], list) or not sch["enum"]):
        issues.append(("error", path, "'enum' must be a non-empty list"))
    if prov == "gemini":
        for k in ("additionalProperties", "$ref", "$schema", "oneOf", "allOf", "patternProperties", "const"):
            if k in sch:
                issues.append(("warning", path, f"Gemini function schemas may not support '{k}'"))
    if t == "object" or "properties" in sch:
        props = sch.get("properties", {})
        if not isinstance(props, dict):
            issues.append(("error", path, "'properties' must be an object"))
            props = {}
        req = sch.get("required", [])
        if not isinstance(req, list) or any(r not in props for r in req if isinstance(r, str)):
            missing = [r for r in (req if isinstance(req, list) else []) if r not in props]
            issues.append(("error", path, f"'required' names unknown properties: {', '.join(map(str, missing))}" if missing else "'required' must be a list"))
        if strict and prov == "gpt":
            if sch.get("additionalProperties") is not False:
                issues.append(("error", path, "Strict mode needs 'additionalProperties': false"))
            if set(props) - set(req if isinstance(req, list) else []):
                issues.append(("error", path, "Strict mode needs every property in 'required'"))
        for k, v in props.items():
            if isinstance(v, dict) and not v.get("description") and top:
                issues.append(("info", f"{path}.{k}", "Add a description so the model knows how to fill this in"))
            _walk(v, f"{path}.{k}", prov, issues, strict)
    if t == "array":
        if "items" not in sch:
            issues.append(("warning" if prov != "gemini" else "error", path, "Array has no 'items' schema"))
        else:
            _walk(sch["items"], path + "[]", prov, issues, strict)
    for k in ("anyOf", "oneOf", "allOf"):
        for i, v in enumerate(sch.get(k, []) if isinstance(sch.get(k), list) else []):
            _walk(v, f"{path}.{k}[{i}]", prov, issues, strict)


@tool(CAT, "tool-function-calling-schema-validator", "check", "Tool / Function-Calling Schema Validator", "ឧបករណ៍ផ្ទៀងផ្ទាត់ Schema ហៅ Tool / Function",
      "Validate tool or function definitions (OpenAI, Anthropic or Gemini style): names, descriptions, parameter schema types, required fields, enums and strict-mode rules.",
      "ផ្ទៀងផ្ទាត់និយមន័យ tool ឬ function (ស្ទីល OpenAI Anthropic ឬ Gemini)៖ ឈ្មោះ ការពិពណ៌នា ប្រភេទ schema ប៉ារ៉ាម៉ែត្រ វាលចាំបាច់ enum និងច្បាប់ strict mode។",
      [area("tools", "Tool definition(s) as JSON", '[{"type":"function","function":{"name":"get_weather","description":"Get the weather for a city","strict":true,"parameters":{"type":"object","properties":{"city":{"type":"string","description":"City name"},"unit":{"type":"string","enum":["c","f"]}},"required":["city","unit"],"additionalProperties":false}}}]'), sel("provider", "Style", "auto", [("auto", "Detect automatically"), ("gpt", "OpenAI"), ("claude", "Anthropic"), ("gemini", "Gemini")])])
def tool_function_calling_schema_validator(p, files_in, limits):
    data = _json(_need(p["tools"], "The tool definition"))
    if isinstance(data, dict) and "tools" in data:
        data = data["tools"]
    if isinstance(data, dict) and "functionDeclarations" in data:
        data = data["functionDeclarations"]
    if isinstance(data, dict):
        data = [data]
    if not isinstance(data, list) or not data:
        raise err("INVALID_JSON", "Expected a tool object or a list of tools.")
    if len(data) > 128:
        raise err("TOO_MANY_LINES", "Use at most 128 tools.")
    names, issues, res = Counter(), [], []
    for i, t in enumerate(data):
        if not isinstance(t, dict):
            issues.append(("error", f"tools[{i}]", "Each tool must be an object"))
            continue
        prov = p["provider"]
        if prov == "auto":
            prov = "gpt" if t.get("type") == "function" or "function" in t else "claude" if "input_schema" in t else "gemini" if "parameters" in t and "name" in t else "gpt"
        fn = t.get("function", t) if prov == "gpt" else t
        name = fn.get("name")
        path = f"tools[{i}]" + (f".{name}" if isinstance(name, str) else "")
        if not isinstance(name, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", name or ""):
            issues.append(("error", path, "Name must be 1-64 letters, numbers, _ or -"))
        else:
            names[name] += 1
        if not str(fn.get("description", "")).strip():
            issues.append(("warning", path, "Add a clear description. Models pick tools from it"))
        elif len(str(fn["description"])) < 15:
            issues.append(("info", path, "Description is very short"))
        key = "input_schema" if prov == "claude" else "parameters"
        sch = fn.get(key)
        if sch is None:
            if prov == "claude":
                issues.append(("error", path, "Anthropic tools need 'input_schema'"))
            else:
                issues.append(("info", path, "No parameters: the tool takes no arguments"))
        else:
            if isinstance(sch, dict) and str(sch.get("type", "")).lower() != "object":
                issues.append(("error", path, "Top-level parameters must have type 'object'"))
            _walk(sch, path, prov, issues, bool(fn.get("strict") or t.get("strict")), top=True)
        res.append({"tool": name or f"#{i}", "style": {"gpt": "OpenAI", "claude": "Anthropic", "gemini": "Gemini"}[prov]})
    for n, c in names.items():
        if c > 1:
            issues.append(("error", n, f"Name used {c} times"))
    errs = sum(1 for x in issues if x[0] == "error")
    return rep(p, {"answer": ("Valid" if not errs else f"{errs} error(s)") + f" - {len(data)} tool(s), {sum(1 for x in issues if x[0] == 'warning')} warning(s)", "valid": "yes" if not errs else "no", "toolCount": len(data), "errors": errs, "tools": res, "issues": [{"level": a, "where": b, "message": c} for a, b, c in issues]}, limits)


# ------------------------------------------------------------------ 12
@tool(CAT, "few-shot-example-formatter", "build", "Few-Shot Example Formatter", "ឧបករណ៍រៀបចំឧទាហរណ៍ Few-Shot",
      "Format input and output pairs into consistent few-shot blocks (XML, Markdown or plain labels) or into chat-style JSONL for training or testing.",
      "រៀបចំគូ input និង output ជាប្លុក few-shot ស្របគ្នា (XML Markdown ឬស្លាកធម្មតា) ឬជា JSONL បែប chat សម្រាប់បណ្តុះបណ្តាល ឬសាកល្បង។",
      [area("pairs", "Pairs (input => output, one per line; or use Input:/Output: blocks separated by ---)", "Great phone, love it => positive\nBroke after a week => negative\nIt is okay I guess => neutral"), sel("format", "Format", "xml", [("xml", "XML <example> blocks"), ("markdown", "Markdown"), ("plain", "Plain labels"), ("jsonl", "Chat JSONL")]), text("in_label", "Input label", "Input", "Input", "Input"), text("out_label", "Output label", "Output", "Output", "Output"),
       text("system", "System prompt (JSONL only, optional)", "Classify the sentiment.", "", "Classify the sentiment."), boolean("number", "Number the examples", True)])
def few_shot_example_formatter(p, files_in, limits):
    raw = _need(p["pairs"], "The pairs")
    pairs = []
    if re.search(r"(?mi)^\s*input\s*:", raw):
        for blk in re.split(r"(?m)^\s*---\s*$", raw):
            m = re.search(r"(?is)input\s*:\s*(.*?)\s*output\s*:\s*(.*)", blk)
            if blk.strip():
                if not m:
                    raise err("INVALID_PAIR", "Each block needs both 'Input:' and 'Output:'.")
                pairs.append((m.group(1).strip(), m.group(2).strip()))
    else:
        for ln in lines_of(raw, cap=1000):
            if "=>" not in ln:
                raise err("INVALID_PAIR", f"Line '{ln[:40]}' needs ' => ' between input and output.")
            a, _, b = ln.partition("=>")
            pairs.append((a.strip(), b.strip()))
    if not pairs or any(not a or not b for a, b in pairs):
        raise err("INVALID_PAIR", "Every pair needs a non-empty input and output.")
    L1, L2 = p["in_label"].strip() or "Input", p["out_label"].strip() or "Output"
    if p["format"] == "jsonl":
        rows = []
        for a, b in pairs:
            ms = ([{"role": "system", "content": p["system"]}] if p["system"].strip() else []) + [{"role": "user", "content": a}, {"role": "assistant", "content": b}]
            rows.append(json.dumps({"messages": ms}, ensure_ascii=False))
        out = "\n".join(rows)
    elif p["format"] == "xml":
        out = "<examples>\n" + "\n".join(f"<example{' index=' + chr(34) + str(i) + chr(34) if p['number'] else ''}>\n<{L1.lower()}>{a}</{L1.lower()}>\n<{L2.lower()}>{b}</{L2.lower()}>\n</example>" for i, (a, b) in enumerate(pairs, 1)) + "\n</examples>"
    elif p["format"] == "markdown":
        out = "\n\n".join(f"{'### Example ' + str(i) + chr(10) if p['number'] else ''}**{L1}:** {a}\n**{L2}:** {b}" for i, (a, b) in enumerate(pairs, 1))
    else:
        out = "\n\n".join(f"{'Example ' + str(i) + ':' + chr(10) if p['number'] else ''}{L1}: {a}\n{L2}: {b}" for i, (a, b) in enumerate(pairs, 1))
    return rep(p, {"answer": f"{len(pairs)} example(s), about {tokens(out)} tokens", "exampleCount": len(pairs), "estimatedTokens": tokens(out), "formatted": out}, limits)


# ------------------------------------------------------------------ 13
@tool(CAT, "embedding-vector-storage-calculator", "estimate", "Embedding Vector Storage Calculator", "ឧបករណ៍គណនាទំហំផ្ទុក Embedding Vector",
      "Work out RAM and disk for a vector index from vector count, dimensions and number type (float32, float16, int8, binary), plus HNSW graph overhead and metadata.",
      "គណនា RAM និងថាស សម្រាប់ vector index ពីចំនួន vector វិមាត្រ និងប្រភេទលេខ (float32 float16 int8 binary) បូកនឹងថ្លៃក្រាហ្វ HNSW និង metadata។",
      [num("count", "Number of vectors", 5000000, 1, 100000000000), num("dims", "Dimensions", 1536, 1, 65536), sel("dtype", "Number type", "float32", [("float32", "float32 (4 bytes)"), ("float16", "float16 (2 bytes)"), ("int8", "int8 (1 byte)"), ("binary", "binary (1 bit)")]), num("m", "HNSW M (links per node)", 16, 2, 128), num("meta_bytes", "Metadata per vector (bytes)", 200, 0, 100000),
       num("replicas", "Copies (replicas)", 1, 1, 20), boolean("keep_original", "Also keep full float32 vectors on disk (for re-ranking)", False)])
def embedding_vector_storage_calculator(p, files_in, limits):
    bpv = {"float32": 4, "float16": 2, "int8": 1, "binary": 0.125}[p["dtype"]]
    vec = p["count"] * p["dims"] * bpv
    graph = p["count"] * (p["m"] * 2 * 4 * 1.1 + 8)
    meta = p["count"] * p["meta_bytes"]
    orig = p["count"] * p["dims"] * 4 if p["keep_original"] and p["dtype"] != "float32" else 0
    ram = (vec + graph) * p["replicas"]
    disk = (vec + graph + meta + orig) * p["replicas"]
    g = lambda b: round(b / 1e9, 3)
    gi = lambda b: round(b / 2 ** 30, 3)
    return rep(p, {"answer": f"RAM about {g(ram)} GB, disk about {g(disk)} GB", "vectorsGB": g(vec), "hnswGraphGB": g(graph), "metadataGB": g(meta), "originalVectorsGB": g(orig), "ramGB": g(ram), "ramGiB": gi(ram), "diskGB": g(disk), "diskGiB": gi(disk), "bytesPerVector": round(vec / p["count"], 2), "compressionVsFloat32": f"{round(4 / bpv, 1)}x", "note": "HNSW graph size is an estimate (about 2 x M links of 4 bytes each, plus 10% overhead). Real engines add their own overhead, so keep 20 to 30 percent spare."}, limits)


# ------------------------------------------------------------------ 14
@tool(CAT, "csv-to-prompt-jsonl-builder", "build", "CSV to Prompt JSONL Builder", "ឧបករណ៍បង្កើត JSONL Prompt ពី CSV",
      "Map CSV columns to system, user and assistant messages and build a chat-format .jsonl file with a row-by-row check for empty values.",
      "ផ្គូផ្គងជួរឈរ CSV ទៅសារ system user និង assistant ហើយបង្កើតឯកសារ .jsonl ទម្រង់ chat ជាមួយការពិនិត្យតម្លៃទទេជួរម្តងមួយៗ។",
      [area("csv", "CSV (first row = column names)", "question,answer,topic\nWhat is 2+2?,4,math\nCapital of Cambodia?,Phnom Penh,geography\nColor of the sky?,Blue,science"), text("user_col", "Column for the user message", "question", "question", "question"), text("assistant_col", "Column for the assistant reply", "answer", "answer", "answer"), text("system_col", "Column for the system message (optional)", "", "topic", ""),
       text("system_text", "Same system message for every row (optional)", "You are a concise tutor.", "", "You are a concise tutor."), sel("skip", "Rows with empty values", "skip", [("skip", "Skip them"), ("error", "Stop with an error")]), sel("output", "Result", "report", [("report", "Preview and counts"), ("jsonl", "Download JSONL")])])
def csv_to_prompt_jsonl_builder(p, files_in, limits):
    rd = csv.DictReader(io.StringIO(_need(p["csv"], "The CSV").strip()))
    cols = rd.fieldnames or []
    for k, lab in (("user_col", "user"), ("assistant_col", "assistant")):
        if p[k].strip() not in cols:
            raise err("COLUMN_NOT_FOUND", f"The {lab} column '{p[k].strip()[:25]}' is not in the CSV. Columns: {', '.join(cols)[:100]}.")
    if p["system_col"].strip() and p["system_col"].strip() not in cols:
        raise err("COLUMN_NOT_FOUND", f"The system column '{p['system_col'].strip()[:25]}' is not in the CSV.")
    rows, skipped = [], 0
    for i, r in enumerate(rd, 2):
        u, a = (r.get(p["user_col"].strip()) or "").strip(), (r.get(p["assistant_col"].strip()) or "").strip()
        if not u or not a:
            if p["skip"] == "error":
                raise err("EMPTY_VALUE", f"CSV row {i} has an empty user or assistant value.")
            skipped += 1
            continue
        sysm = (r.get(p["system_col"].strip()) or "").strip() if p["system_col"].strip() else p["system_text"].strip()
        rows.append({"messages": ([{"role": "system", "content": sysm}] if sysm else []) + [{"role": "user", "content": u}, {"role": "assistant", "content": a}]})
        if len(rows) > 20000:
            raise err("TOO_MANY_LINES", "Use at most 20,000 rows.")
    if not rows:
        raise err("EMPTY_INPUT", "No usable rows were found.")
    lines = [json.dumps(r, ensure_ascii=False) for r in rows]
    if p["output"] == "jsonl":
        return binary(p, ("\n".join(lines) + "\n").encode("utf-8"), "training.jsonl", "application/x-ndjson", limits, {"answer": f"{len(rows)} rows"})
    return rep(p, {"answer": f"{len(rows)} example(s) built, {skipped} skipped", "examples": len(rows), "skipped": skipped, "estimatedTokens": sum(tokens(x) for x in lines), "firstLines": "\n".join(lines[:3])}, limits)


# ------------------------------------------------------------------ 15
@tool(CAT, "prompt-whitespace-token-compressor", "build", "Prompt Whitespace & Token Compressor", "ឧបករណ៍បង្រួមចន្លោះទទេ និង Token ក្នុង Prompt",
      "Trim a prompt safely: remove trailing spaces, extra blank lines, repeated spaces, duplicate lines and HTML comments. Code blocks stay untouched. Shows tokens before and after.",
      "កាត់បន្ថយ prompt ដោយសុវត្ថិភាព៖ លុបចន្លោះចុងបន្ទាត់ បន្ទាត់ទទេលើស ចន្លោះស្ទួន បន្ទាត់ស្ទួន និងមតិយោបល់ HTML។ ប្លុកកូដមិនប៉ះពាល់ទេ។ បង្ហាញ token មុន និងក្រោយ។",
      [area("text", "Prompt", "You are   a helpful assistant.   \n\n\n\nRules:\n\t- Be   brief.\n\t- Be   brief.\n<!-- internal note -->\n\n\n\n```python\nx  =  1   \n```\n"), boolean("trailing", "Remove trailing spaces", True), boolean("blank", "Collapse blank lines to one", True), boolean("spaces", "Collapse repeated spaces inside sentences", True), boolean("tabs", "Turn tabs into 2 spaces", True), boolean("dups", "Remove duplicate back-to-back lines", True), boolean("comments", "Remove HTML comments", True)])
def prompt_whitespace_token_compressor(p, files_in, limits):
    s = _need(p["text"]).replace("\r\n", "\n")
    parts = re.split(r"(```.*?```)", s, flags=re.S)
    out = []
    for i, seg in enumerate(parts):
        if i % 2:
            out.append(seg)
            continue
        if p["comments"]:
            seg = re.sub(r"<!--.*?-->[ \t]*\n?", "", seg, flags=re.S)
        if p["tabs"]:
            seg = seg.replace("\t", "  ")
        if p["spaces"]:
            seg = re.sub(r"(?<=\S) {2,}(?=\S)", " ", seg)
        if p["trailing"]:
            seg = re.sub(r"[ \t]+$", "", seg, flags=re.M)
        if p["dups"]:
            ls, res = seg.split("\n"), []
            for ln in ls:
                if res and ln.strip() and ln.strip() == res[-1].strip():
                    continue
                res.append(ln)
            seg = "\n".join(res)
        if p["blank"]:
            seg = re.sub(r"\n{3,}", "\n\n", seg)
        out.append(seg)
    r = "".join(out).strip("\n") + "\n"
    a, b = tokens(s), tokens(r)
    return rep(p, {"answer": f"{a} to {b} tokens ({round(100 * (a - b) / a, 1) if a else 0}% saved)", "tokensBefore": a, "tokensAfter": b, "tokensSaved": a - b, "charsBefore": len(s), "charsAfter": len(r), "compressed": r, "note": "Code blocks inside ``` fences are left exactly as they were. Indentation inside lists is kept."}, limits)


# ------------------------------------------------------------------ 16
@tool(CAT, "llm-context-price-comparison-matrix", "estimate", "LLM Context & Price Comparison Matrix", "ម៉ាទ្រីសប្រៀបធៀបតម្លៃ និង Context របស់ LLM",
      "Compare models you define (context size, input and output price) against your workload. Shows monthly cost, whether the prompt fits and the cheapest option. You enter the prices.",
      "ប្រៀបធៀបម៉ូដែលដែលអ្នកកំណត់ (ទំហំ context តម្លៃ input និង output) ជាមួយបន្ទុកការងាររបស់អ្នក។ បង្ហាញថ្លៃប្រចាំខែ prompt ដាក់ចូលឬអត់ និងជម្រើសថោកបំផុត។ អ្នកបញ្ចូលតម្លៃដោយខ្លួនឯង។",
      [area("models", "Models (name | context tokens | input price per 1M | output price per 1M)", "Example Small | 128000 | 0.15 | 0.60\nExample Medium | 200000 | 3 | 15\nExample Large | 1000000 | 5 | 25"), num("in_tokens", "Input tokens per call", 3000, 1, 10000000), num("out_tokens", "Output tokens per call", 600, 0, 10000000), num("calls", "Calls per month", 100000, 1, 1000000000), text("currency", "Currency symbol", "$", "$", "$")])
def llm_context_price_comparison_matrix(p, files_in, limits):
    rows = []
    for n, c, pi, po, *_ in _rows_n(p["models"]):
        ctx = int(float(c.replace(",", "")))
        pi_, po_ = float(pi), float(po)
        if min(ctx, pi_, po_) < 0:
            raise err("INVALID_NUMBER", f"Numbers for {n[:20]} must be zero or more.")
        per = (p["in_tokens"] * pi_ + p["out_tokens"] * po_) / 1e6
        fits = p["in_tokens"] + p["out_tokens"] <= ctx
        rows.append({"model": n, "context": ctx, "inputPer1M": pi_, "outputPer1M": po_, "costPerCall": round(per, 6), "costPerMonth": round(per * p["calls"], 2), "fits": "yes" if fits else "no", "maxInputWithReply": max(0, ctx - p["out_tokens"])})
    ok = [r for r in rows if r["fits"] == "yes"]
    cheap = min(ok, key=lambda r: r["costPerMonth"]) if ok else None
    rows.sort(key=lambda r: (r["fits"] == "no", r["costPerMonth"]))
    c = p["currency"]
    return rep(p, {"answer": f"Cheapest that fits: {cheap['model']} at {c}{cheap['costPerMonth']:,.2f} per month" if cheap else "No model fits this prompt size", "cheapest": cheap["model"] if cheap else "none", "mostExpensive": max(rows, key=lambda r: r["costPerMonth"])["model"], "matrix": rows, "note": "Prices are what you typed in. Check each provider's current price list before you decide."}, limits)


def _rows_n(raw):
    out = []
    for ln in lines_of(raw, cap=100):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 4:
            raise err("INVALID_LINE", f"Line '{ln[:40]}' needs name | context | input price | output price.")
        try:
            float(parts[1].replace(",", "")), float(parts[2]), float(parts[3])
        except ValueError:
            raise err("INVALID_NUMBER", f"Line '{ln[:40]}' has a number that cannot be read.") from None
        out.append(parts)
    if not out:
        raise err("EMPTY_INPUT", "Add at least one model line.")
    return out
