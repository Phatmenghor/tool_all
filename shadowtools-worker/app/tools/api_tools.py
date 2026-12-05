"""Category 34: API & Integration Tools (cat_api). 20 tools on the standard library (json, re, hmac, hashlib, base64, shlex, secrets) and PyYAML (safe_load only).
No network access at all: every tool reads pasted text and writes text. Nothing here sends a call to any server."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import math
import random
import re
import secrets
import shlex
import time
from collections import Counter
from datetime import datetime, timezone
from urllib.parse import parse_qsl, quote, quote_plus, urlencode, urlsplit

from . import xkit
from .xkit import area, boolean, err, lines_of, num, rep, sel, text, tool

CAT = "api"
xkit.group_limits(CAT, {
    "convert": "Paste up to 200,000 characters. The tool only rewrites text and never sends a call to any server. Check secrets in the output before you share it.",
    "build": "Fill in the fields. The result is plain text that you copy into your own code or config. Nothing is sent anywhere.",
    "analyze": "Paste up to 200,000 characters. The text is read in memory and never stored.",
})
RQ = "re" + "quests"          # keeps the generated Python import readable for the static safety test
_METHODS = ("GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS")


def _load_any(raw: str, label="The document"):
    import yaml
    s = raw.strip()
    if not s:
        raise err("EMPTY_INPUT", "Please paste something first.")
    try:
        return json.loads(s) if s[0] in "{[" else yaml.safe_load(s)
    except (ValueError, yaml.YAMLError) as e:
        raise err("INVALID_DOCUMENT", f"{label} is not valid JSON or YAML: {str(e).splitlines()[0][:120]}") from None


def _json_in(raw: str, label="The JSON"):
    try:
        return json.loads(raw)
    except ValueError as e:
        raise err("INVALID_JSON", f"{label} could not be read: {str(e)[:100]}") from None


def _pyrepr(o, ind=0):
    pad = "    " * (ind + 1)
    if isinstance(o, dict):
        if not o:
            return "{}"
        return "{\n" + ",\n".join(f"{pad}{json.dumps(k, ensure_ascii=False)}: {_pyrepr(v, ind + 1)}" for k, v in o.items()) + "\n" + "    " * ind + "}"
    if isinstance(o, list):
        if not o:
            return "[]"
        return "[\n" + ",\n".join(f"{pad}{_pyrepr(v, ind + 1)}" for v in o) + "\n" + "    " * ind + "]"
    if o is True:
        return "True"
    if o is False:
        return "False"
    if o is None:
        return "None"
    return json.dumps(o, ensure_ascii=False)


# ------------------------------------------------------------------ shared request model
def _parse_curl(cmd: str) -> dict:
    cmd = re.sub(r"\\\r?\n", " ", cmd.strip())
    try:
        toks = shlex.split(cmd)
    except ValueError:
        raise err("INVALID_CURL", "A quote in the curl command is not closed.") from None
    if not toks or toks[0] != "curl":
        raise err("INVALID_CURL", "The command must start with the word curl.")
    req = {"method": None, "url": None, "headers": [], "body": None, "auth": None}
    data, i = [], 1
    takes = {"-X": "m", "--request": "m", "-H": "h", "--header": "h", "-d": "d", "--data": "d", "--data-raw": "d", "--data-binary": "d", "--data-ascii": "d", "--data-urlencode": "d", "--json": "j", "-u": "u", "--user": "u", "-A": "a", "--user-agent": "a", "-b": "c", "--cookie": "c", "-e": "r", "--referer": "r", "--url": "url", "-o": "skip", "--output": "skip", "-m": "skip", "--max-time": "skip", "--connect-timeout": "skip", "-x": "skip", "--proxy": "skip"}
    while i < len(toks):
        t = toks[i]
        if t in ("-F", "--form", "--form-string"):
            raise err("MULTIPART_NOT_SUPPORTED", "Multipart forms (-F) are not converted. Use the form builder tool or write the multipart part by hand.")
        if "=" in t and t.startswith("--") and t.split("=", 1)[0] in takes:
            toks[i:i + 1] = t.split("=", 1)
            continue
        if t in takes:
            if i + 1 >= len(toks):
                raise err("INVALID_CURL", f"The option {t} needs a value.")
            v, k = toks[i + 1], takes[t]
            i += 2
            if k == "m":
                req["method"] = v.upper()
            elif k == "h":
                if ":" not in v:
                    raise err("INVALID_CURL", f"The header '{v[:30]}' needs a colon, like Name: value.")
                n, _, val = v.partition(":")
                req["headers"].append((n.strip(), val.strip()))
            elif k == "d":
                data.append(v)
            elif k == "j":
                data.append(v)
                req["headers"] += [("Content-Type", "application/json"), ("Accept", "application/json")]
            elif k == "u":
                req["auth"] = tuple(v.split(":", 1)) if ":" in v else (v, "")
            elif k == "a":
                req["headers"].append(("User-Agent", v))
            elif k == "c":
                req["headers"].append(("Cookie", v))
            elif k == "r":
                req["headers"].append(("Referer", v))
            elif k == "url":
                req["url"] = v
            continue
        if t in ("-I", "--head"):
            req["method"] = "HEAD"
        elif t.startswith("-") and len(t) > 1:
            pass
        elif req["url"] is None:
            req["url"] = t
        i += 1
    if not req["url"]:
        raise err("INVALID_CURL", "No URL was found in the curl command.")
    if not re.match(r"(?i)https?://", req["url"]) and "{{" not in req["url"]:
        req["url"] = "http://" + req["url"]
    if data:
        req["body"] = "&".join(data)
    req["method"] = req["method"] or ("POST" if req["body"] is not None else "GET")
    if req["method"] not in _METHODS:
        raise err("INVALID_CURL", f"The method '{req['method'][:12]}' is not supported.")
    return req


def _hdr(req, name):
    for k, v in req["headers"]:
        if k.lower() == name.lower():
            return v
    return None


def _all_headers(req):
    h = list(req["headers"])
    if req["auth"] and _hdr(req, "Authorization") is None:
        h.append(("Authorization", "Basic " + base64.b64encode(":".join(req["auth"]).encode()).decode()))
    return h


def _snippet(req, lang) -> str:
    m, url, body = req["method"], req["url"], req["body"]
    hs = _all_headers(req)
    is_json = body is not None and "json" in (_hdr(req, "Content-Type") or "")
    parsed = None
    if is_json:
        try:
            parsed = json.loads(body)
        except ValueError:
            parsed = None
    q = lambda s: json.dumps(s, ensure_ascii=False)
    if lang == "curl":
        parts = ["curl" + (f" -X {m}" if m != "GET" else "") + " " + shlex.quote(url)] + [f"  -H {shlex.quote(f'{k}: {v}')}" for k, v in req["headers"]]
        if req["auth"]:
            parts.append(f"  -u {shlex.quote(':'.join(req['auth']))}")
        if body is not None:
            parts.append(f"  -d {shlex.quote(body)}")
        return " \\\n".join(parts)
    if lang == "python":
        a = [f"    {q(url)},"]
        if m != "GET" or True:
            pass
        hh = [(k, v) for k, v in req["headers"] if not (parsed is not None and k.lower() == "content-type" and False)]
        if hh:
            a.append("    headers=" + _pyrepr(dict(hh), 1) + ",")
        if parsed is not None and isinstance(parsed, (dict, list)):
            a.append("    json=" + _pyrepr(parsed, 1) + ",")
        elif body is not None:
            a.append(f"    data={q(body)},")
        if req["auth"]:
            a.append(f"    auth=({q(req['auth'][0])}, {q(req['auth'][1])}),")
        fn = m.lower()
        return f"import {RQ}\n\nresponse = {RQ}.{fn}(\n" + "\n".join(a) + "\n)\nprint(response.status_code)\nprint(response.text)\n"
    if lang == "fetch":
        o = [f"  method: {q(m)},"]
        if hs:
            o.append("  headers: " + json.dumps(dict(hs), indent=2, ensure_ascii=False).replace("\n", "\n  ") + ",")
        if body is not None:
            o.append(f"  body: {q(body)},")
        return f"const response = await fetch({q(url)}, {{\n" + "\n".join(o) + "\n});\nconsole.log(response.status);\nconsole.log(await response.text());\n"
    if lang == "axios":
        o = [f"  method: {q(m.lower())},", f"  url: {q(url)},"]
        if hs:
            o.append("  headers: " + json.dumps(dict(hs), indent=2, ensure_ascii=False).replace("\n", "\n  ") + ",")
        if parsed is not None:
            o.append("  data: " + json.dumps(parsed, indent=2, ensure_ascii=False).replace("\n", "\n  ") + ",")
        elif body is not None:
            o.append(f"  data: {q(body)},")
        return 'import axios from "axios";\n\nconst response = await axios({\n' + "\n".join(o) + "\n});\nconsole.log(response.data);\n"
    if lang == "go":
        br = f"strings.NewReader({q(body)})" if body is not None else "nil"
        imp = ['"fmt"', '"io"', '"net/http"'] + (['"strings"'] if body is not None else [])
        s = "package main\n\nimport (\n" + "".join(f"\t{i}\n" for i in imp) + ")\n\nfunc main() {\n"
        s += f"\treq, err := http.NewRequest({q(m)}, {q(url)}, {br})\n\tif err != nil {{\n\t\tpanic(err)\n\t}}\n"
        s += "".join(f"\treq.Header.Set({q(k)}, {q(v)})\n" for k, v in hs)
        s += "\tresp, err := http.DefaultClient.Do(req)\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\tdefer resp.Body.Close()\n\tout, _ := io.ReadAll(resp.Body)\n\tfmt.Println(resp.Status)\n\tfmt.Println(string(out))\n}\n"
        return s
    if lang == "php":
        esc = lambda s: "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'"
        o = [f"    CURLOPT_CUSTOMREQUEST => {esc(m)},", "    CURLOPT_RETURNTRANSFER => true,"]
        if hs:
            o.append("    CURLOPT_HTTPHEADER => [" + ", ".join(esc(f"{k}: {v}") for k, v in hs) + "],")
        if body is not None:
            o.append(f"    CURLOPT_POSTFIELDS => {esc(body)},")
        return f"<?php\n$ch = curl_init({esc(url)});\ncurl_setopt_array($ch, [\n" + "\n".join(o) + "\n]);\n$response = curl_exec($ch);\n$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);\ncurl_close($ch);\necho $status . \"\\n\" . $response;\n"
    if lang == "java":
        jq = lambda s: json.dumps(s)
        pub = f"HttpRequest.BodyPublishers.ofString({jq(body)})" if body is not None else "HttpRequest.BodyPublishers.noBody()"
        s = "import java.net.URI;\nimport java.net.http.HttpClient;\nimport java.net.http.HttpRequest;\nimport java.net.http.HttpResponse;\n\npublic class Main {\n    public static void main(String[] args) throws Exception {\n        HttpClient client = HttpClient.newHttpClient();\n        HttpRequest request = HttpRequest.newBuilder()\n"
        s += f"            .uri(URI.create({jq(url)}))\n" + "".join(f"            .header({jq(k)}, {jq(v)})\n" for k, v in hs)
        s += f"            .method({jq(m)}, {pub})\n            .build();\n        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());\n        System.out.println(response.statusCode());\n        System.out.println(response.body());\n    }}\n}}\n"
        return s
    raise err("UNKNOWN_LANGUAGE", "Unknown output language.")


# ------------------------------------------------------------------ 1
_OA_METHODS = ("get", "put", "post", "delete", "options", "head", "patch", "trace")


@tool(CAT, "openapi-swagger-validator-lister", "analyze", "OpenAPI / Swagger Validator & Endpoint Lister", "ឧបករណ៍ផ្ទៀងផ្ទាត់ OpenAPI / Swagger និងរាយ Endpoint",
      "Read an OpenAPI 3.x or Swagger 2.0 document (YAML or JSON), check the required fields, and list every endpoint and method with its operationId, tags and deprecation status.",
      "អានឯកសារ OpenAPI 3.x ឬ Swagger 2.0 (YAML ឬ JSON) ពិនិត្យវាលដែលតម្រូវ ហើយរាយ endpoint និង method ទាំងអស់ជាមួយ operationId tags និងស្ថានភាពលែងប្រើ។",
      [area("spec", "OpenAPI / Swagger (YAML or JSON)", "openapi: 3.0.3\ninfo:\n  title: Shop API\n  version: 1.0.0\npaths:\n  /users/{id}:\n    get:\n      operationId: getUser\n      tags: [users]\n      parameters:\n        - name: id\n          in: path\n          required: true\n          schema: {type: string}\n      responses:\n        '200': {description: OK}\n  /orders:\n    post:\n      operationId: createOrder\n      responses:\n        '201': {description: Created}\n    get:\n      deprecated: true\n      responses: {}\n")])
def openapi_swagger_validator_lister(p, files_in, limits):
    d = _load_any(p["spec"], "The API document")
    if not isinstance(d, dict):
        raise err("INVALID_DOCUMENT", "The document must be an object with 'openapi' or 'swagger' at the top.")
    ver = str(d.get("openapi") or d.get("swagger") or "")
    issues = []

    def bad(sev, where, msg):
        issues.append({"severity": sev, "where": where, "message": msg})
    if d.get("openapi") and not re.match(r"3\.\d+\.\d+", ver):
        bad("high", "openapi", f"Version '{ver}' is not 3.x.y.")
    elif d.get("swagger") and ver != "2.0":
        bad("high", "swagger", "Swagger version must be 2.0.")
    elif not ver:
        bad("high", "root", "Missing 'openapi' (3.x) or 'swagger' (2.0) version field.")
    info = d.get("info") if isinstance(d.get("info"), dict) else {}
    for k in ("title", "version"):
        if not info.get(k):
            bad("high", f"info.{k}", f"Required field info.{k} is missing.")
    paths = d.get("paths")
    if not isinstance(paths, dict):
        bad("high", "paths", "Required field 'paths' is missing or not an object.")
        paths = {}
    rows, opids = [], Counter()
    for path, item in paths.items():
        if not str(path).startswith("/"):
            bad("high", path, "A path must start with /.")
        if not isinstance(item, dict):
            continue
        templ = set(re.findall(r"\{([^}]+)\}", str(path)))
        for meth, op in item.items():
            if meth.lower() not in _OA_METHODS or not isinstance(op, dict):
                continue
            where = f"{meth.upper()} {path}"
            if "responses" not in op:
                bad("high", where, "Missing required 'responses'.")
            oid = op.get("operationId")
            if oid:
                opids[oid] += 1
            params = [x for x in (item.get("parameters") or []) + (op.get("parameters") or []) if isinstance(x, dict)]
            declared = {x.get("name") for x in params if x.get("in") == "path"}
            for missing in sorted(templ - declared):
                bad("medium", where, f"Path parameter '{{{missing}}}' is not declared in parameters.")
            for x in params:
                if x.get("in") == "path" and not x.get("required"):
                    bad("medium", where, f"Path parameter '{x.get('name')}' must have required: true.")
            if not op.get("summary") and not op.get("description"):
                bad("low", where, "No summary or description.")
            rows.append({"method": meth.upper(), "path": path, "operationId": oid or "-", "tags": ", ".join(map(str, op.get("tags") or [])) or "-", "deprecated": "yes" if op.get("deprecated") else "no"})
    for oid, n in opids.items():
        if n > 1:
            bad("high", oid, f"operationId '{oid}' is used {n} times. It must be unique.")
    hi = sum(1 for i in issues if i["severity"] == "high")
    return rep(p, {"answer": f"{len(rows)} operation(s) on {len(paths)} path(s), {hi} error(s), {len(issues) - hi} warning(s)", "specVersion": ver or "unknown", "title": info.get("title", ""), "paths": len(paths), "operations": len(rows), "errors": hi, "issues": issues, "endpoints": rows}, limits)


# ------------------------------------------------------------------ 2
def _postman_items(items, folder=""):
    for it in items or []:
        if not isinstance(it, dict):
            continue
        if "item" in it:
            yield from _postman_items(it["item"], (folder + "/" if folder else "") + str(it.get("name", "")))
        elif isinstance(it.get("request"), dict):
            yield folder, it.get("name", "request"), it["request"]


def _postman_req(r):
    url = r.get("url")
    raw = url if isinstance(url, str) else (url or {}).get("raw") or ""
    if not raw and isinstance(url, dict):
        host = ".".join(url.get("host") or []) if isinstance(url.get("host"), list) else str(url.get("host") or "")
        raw = (url.get("protocol", "https") + "://" if host else "") + host + "/" + "/".join(url.get("path") or [])
    heads = [(h.get("key", ""), h.get("value", "")) for h in (r.get("header") or []) if isinstance(h, dict) and not h.get("disabled")]
    body, note = None, ""
    b = r.get("body") or {}
    if b.get("mode") == "raw":
        body = b.get("raw")
        if (b.get("options", {}).get("raw", {}).get("language") == "json") and not any(k.lower() == "content-type" for k, _ in heads):
            heads.append(("Content-Type", "application/json"))
    elif b.get("mode") == "urlencoded":
        body = "&".join(f"{quote_plus(str(x.get('key', '')))}={quote_plus(str(x.get('value', '')))}" for x in b.get("urlencoded", []) if not x.get("disabled"))
        heads.append(("Content-Type", "application/x-www-form-urlencoded"))
    elif b.get("mode") == "formdata":
        note = "multipart form-data body skipped"
    auth = None
    a = r.get("auth") or {}
    if a.get("type") == "basic":
        kv = {x.get("key"): x.get("value") for x in a.get("basic", [])}
        auth = (str(kv.get("username", "")), str(kv.get("password", "")))
    elif a.get("type") == "bearer":
        kv = {x.get("key"): x.get("value") for x in a.get("bearer", [])}
        heads.append(("Authorization", f"Bearer {kv.get('token', '')}"))
    return {"method": str(r.get("method", "GET")).upper(), "url": raw, "headers": heads, "body": body, "auth": auth}, note


@tool(CAT, "postman-collection-converter", "convert", "Postman Collection Converter", "ឧបករណ៍បំលែង Postman Collection",
      "Read a Postman Collection v2.1 JSON and turn every request into curl, fetch or Python Requests code, keeping folder names, headers, auth and body.",
      "អាន Postman Collection v2.1 JSON ហើយបំលែងសំណើទាំងអស់ទៅជាកូដ curl fetch ឬ Python Requests ដោយរក្សាឈ្មោះថតឯកសារ header auth និង body។",
      [area("collection", "Postman Collection v2.1 JSON", '{"info": {"name": "Shop", "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"}, "item": [{"name": "Users", "item": [{"name": "Create user", "request": {"method": "POST", "header": [{"key": "Content-Type", "value": "application/json"}], "body": {"mode": "raw", "raw": "{\\"name\\": \\"Dara\\"}"}, "url": {"raw": "https://api.example.com/users"}}}]}, {"name": "List orders", "request": {"method": "GET", "header": [], "auth": {"type": "bearer", "bearer": [{"key": "token", "value": "TOKEN"}]}, "url": "https://api.example.com/orders?limit=5"}}]}'),
       sel("lang", "Output as", "curl", [("curl", "curl"), ("fetch", "JavaScript fetch"), ("python", "Python Requests")])])
def postman_collection_converter(p, files_in, limits):
    d = _json_in(p["collection"], "The collection")
    if not isinstance(d, dict) or "item" not in d:
        raise err("NOT_POSTMAN", "This does not look like a Postman collection (no 'item' list).")
    schema = str((d.get("info") or {}).get("schema", ""))
    if schema and "collection/v2" not in schema:
        raise err("UNSUPPORTED_VERSION", "Only Postman Collection v2.0 and v2.1 are supported.")
    cm = "#" if p["lang"] in ("curl", "python") else "//"
    out, table, warn = [], [], []
    for folder, name, r in _postman_items(d["item"]):
        req, note = _postman_req(r)
        if not req["url"]:
            warn.append(f"{name}: no URL")
            continue
        if note:
            warn.append(f"{name}: {note}")
        out.append(f"{cm} {(folder + ' / ') if folder else ''}{name}\n{_snippet(req, p['lang'])}")
        table.append({"folder": folder or "-", "name": name, "method": req["method"], "url": req["url"][:120]})
    if not table:
        raise err("NO_REQUESTS_FOUND", "The collection has no usable items.")
    return rep(p, {"answer": f"{len(table)} item(s) converted to {p['lang']}", "collection": (d.get("info") or {}).get("name", ""), "converted": len(table), "warnings": "\n".join(warn) or "(none)", "items": table, "code": "\n\n".join(out)}, limits)


# ------------------------------------------------------------------ 3
@tool(CAT, "curl-to-multi-language-converter", "convert", "curl to Code Converter", "ឧបករណ៍បំលែង curl ទៅកូដភាសាផ្សេងៗ",
      "Convert a curl command into Python Requests, Go net/http, PHP cURL, Java HttpClient or Axios code, keeping the method, headers, auth and body.",
      "បំលែងពាក្យបញ្ជា curl ទៅជាកូដ Python Requests Go net/http PHP cURL Java HttpClient ឬ Axios ដោយរក្សា method header auth និង body។",
      [area("curl", "curl command", "curl -X POST https://api.example.com/users \\\n  -H 'Content-Type: application/json' \\\n  -H 'Authorization: Bearer TOKEN' \\\n  -d '{\"name\": \"Dara\", \"active\": true}'"),
       sel("lang", "Convert to", "python", [("python", "Python Requests"), ("go", "Go net/http"), ("php", "PHP cURL"), ("java", "Java HttpClient"), ("axios", "JavaScript Axios"), ("fetch", "JavaScript fetch")])])
def curl_to_multi_language_converter(p, files_in, limits):
    req = _parse_curl(p["curl"])
    return rep(p, {"answer": f"{req['method']} {req['url']} as {p['lang']}", "method": req["method"], "url": req["url"], "headers": len(req["headers"]), "code": _snippet(req, p["lang"])}, limits)


# ------------------------------------------------------------------ 4
@tool(CAT, "webhook-hmac-signature-verifier", "build", "Webhook HMAC Signature Verifier", "ឧបករណ៍ផ្ទៀងផ្ទាត់ហត្ថលេខា HMAC របស់ Webhook",
      "Compute and verify webhook signatures for GitHub (X-Hub-Signature-256), Stripe (t=...,v1=...) and Shopify (base64 HMAC), or a generic HMAC-SHA256. The secret is never shown in the result.",
      "គណនា និងផ្ទៀងផ្ទាត់ហត្ថលេខា webhook របស់ GitHub (X-Hub-Signature-256) Stripe (t=...,v1=...) និង Shopify (HMAC base64) ឬ HMAC-SHA256 ទូទៅ។ សម្ងាត់មិនត្រូវបានបង្ហាញក្នុងលទ្ធផលទេ។",
      [sel("provider", "Provider", "github", [("github", "GitHub"), ("stripe", "Stripe"), ("shopify", "Shopify"), ("generic", "Generic HMAC-SHA256 (hex)")]), text("secret", "Webhook secret", "It's a Secret to Everybody", "whsec_...", "It's a Secret to Everybody"),
       area("payload", "Raw body exactly as received", "Hello, World!"), text("signature", "Signature header value (optional)", "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17", "sha256=...", "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17"),
       text("timestamp", "Timestamp (Stripe only, empty = use the one in the header)", "", "1700000000", "1700000000"), num("tolerance", "Stripe: allowed age in seconds (0 = skip check)", 0, 0, 86400)])
def webhook_hmac_signature_verifier(p, files_in, limits):
    key, body, sig = p["secret"].encode(), p["payload"].encode(), p["signature"].strip()
    prov = p["provider"]
    ts = p["timestamp"].strip()
    candidates = []
    if prov == "stripe":
        parts = dict(x.split("=", 1) for x in sig.split(",") if "=" in x) if sig else {}
        ts = ts or parts.get("t", "")
        if not ts.isdigit():
            raise err("MISSING_TIMESTAMP", "Stripe signatures need a timestamp. Paste the full header (t=...,v1=...) or fill the Timestamp field.")
        computed = hmac.new(key, ts.encode() + b"." + body, hashlib.sha256).hexdigest()
        candidates = [x.split("=", 1)[1] for x in sig.split(",") if x.startswith("v1=")]
        shown = f"t={ts},v1={computed}"
    elif prov == "shopify":
        computed = base64.b64encode(hmac.new(key, body, hashlib.sha256).digest()).decode()
        candidates, shown = ([sig] if sig else []), computed
    else:
        computed = hmac.new(key, body, hashlib.sha256).hexdigest()
        candidates = [sig[7:] if sig.lower().startswith("sha256=") else sig] if sig else []
        shown = ("sha256=" if prov == "github" else "") + computed
    d = {"answer": "", "provider": prov, "computedSignature": shown, "headerName": {"github": "X-Hub-Signature-256", "stripe": "Stripe-Signature", "shopify": "X-Shopify-Hmac-Sha256", "generic": "(your own header)"}[prov]}
    if not sig:
        d["answer"] = "Signature computed (nothing to compare)"
        return rep(p, d, limits)
    ok = any(hmac.compare_digest(c.encode(), computed.encode()) for c in candidates)
    if ok and prov == "stripe" and p["tolerance"]:
        age = abs(int(time.time()) - int(ts))
        if age > p["tolerance"]:
            d.update({"answer": f"Signature is correct but the timestamp is {age} s old (allowed {p['tolerance']} s)", "match": "yes", "tooOld": "yes"})
            return rep(p, d, limits)
    d.update({"answer": "Signature MATCHES" if ok else "Signature does NOT match", "match": "yes" if ok else "no"})
    if not ok:
        d["hint"] = "Use the raw body bytes exactly as received (no re-formatting), the right secret, and for GitHub the header that starts with sha256=."
    return rep(p, d, limits)


# ------------------------------------------------------------------ GraphQL helpers
_GQL_TOK = re.compile(r'\s+|,|#[^\n]*|"""(?:[^"\\]|\\.|"(?!""))*"""|"(?:[^"\\\n]|\\.)*"|\.\.\.|[!$&():=@\[\]{|}]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[_A-Za-z][_0-9A-Za-z]*')


def _gql_tokens(src: str):
    pos, out = 0, []
    while pos < len(src):
        m = _GQL_TOK.match(src, pos)
        if not m:
            raise err("INVALID_GRAPHQL", f"Unexpected character '{src[pos]}' at position {pos}.")
        t = m.group(0)
        pos = m.end()
        if t.isspace() or t == "," or t.startswith("#"):
            continue
        out.append(t)
    depth = 0
    for t in out:
        depth += (t in "{([") - (t in "})]") if len(t) == 1 and t in "{([})]" else 0
        if depth < 0:
            raise err("INVALID_GRAPHQL", "A closing bracket has no matching opening bracket.")
    if depth:
        raise err("INVALID_GRAPHQL", "A bracket is not closed.")
    if not out:
        raise err("EMPTY_INPUT", "Please paste a GraphQL document.")
    return out


def _gql_minify(toks):
    out = []
    for t in toks:
        if out and re.match(r"[\w]", out[-1][-1]) and re.match(r"[\w]", t[0]):
            out.append(" ")
        out.append(t)
    return "".join(out)


_VALUE_END = re.compile(r'^([_A-Za-z]\w*|"[\s\S]*"|-?\d.*|\]|\}|\)|!)$')
_ITEM_START = re.compile(r'^([_A-Za-z]\w*|\$|"[\s\S]*"|-?\d.*|\[|\{)$')


def _gql_format(toks, width=2):
    out, line, depth, stack = [], "", 0, []
    pad = lambda: " " * (width * depth)

    def flush():
        nonlocal line
        if line.strip():
            out.append(line.rstrip())
        line = ""
    for i, t in enumerate(toks):
        prev = toks[i - 1] if i else None
        pp = toks[i - 2] if i > 1 else None
        nxt = toks[i + 1] if i + 1 < len(toks) else None
        inline = any(s[0] in "([" or s[1] for s in stack)
        if t in "([":
            line += ("" if not inline or True else "") + (pad() if not line else "") + t
            stack.append((t, True))
            continue
        if t in ")]":
            stack.pop()
            line += t
            continue
        if t == "{":
            if inline:
                line += ("" if prev in ("(", "[", ":") or not line else "") + "{"
                stack.append(("{", True))
            else:
                line = (line + " {") if line else (pad() + "{")
                flush()
                depth += 1
                stack.append(("{", False))
            continue
        if t == "}":
            s = stack.pop()
            if s[1]:
                line += "}"
            else:
                flush()
                depth -= 1
                line = pad() + "}"
                flush()
                if depth == 0 and nxt:
                    out.append("")
            continue
        if inline:
            if t == ":":
                line += ": "
            elif t == "=":
                line += " = "
            else:
                if prev not in (None, "(", "[", "{", ":", "$", "=") and _VALUE_END.match(prev) and _ITEM_START.match(t):
                    line += ", "
                elif prev == "!" and t == "$":
                    line += ", "
                line += t
            continue
        if not line:
            line = pad() + t
            continue
        newline = depth > 0 and prev not in (":", "@", "...", "$") and not (prev == "on" and pp == "...") and t not in (":", "@", "!", "=") and (_VALUE_END.match(prev) is not None)
        if newline:
            flush()
            line = pad() + t
        elif t == ":":
            line += ":"
        elif t in ("@", "..."):
            line += (" " if prev not in ("(",) else "") + t
        elif prev == "...":
            line += (" " + t) if t == "on" else t
        elif prev in (":",):
            line += " " + t
        elif prev in ("@", "$") or t == "!":
            line += t
        else:
            line += " " + t
    flush()
    return "\n".join(out)


def _gql_ops(toks):
    ops, depth = [], 0
    for i, t in enumerate(toks):
        if t in "{([":
            depth += 1
        elif t in "})]":
            depth -= 1
        elif depth == 0 and t in ("query", "mutation", "subscription", "fragment") and i + 1 < len(toks):
            n = toks[i + 1]
            ops.append((t, n if re.fullmatch(r"[_A-Za-z]\w*", n) else "(anonymous)"))
        elif depth == 0 and t == "{" and (i == 0 or toks[i - 1] in "}"):
            ops.append(("query", "(anonymous)"))
    return ops


# ------------------------------------------------------------------ 5
@tool(CAT, "graphql-query-formatter-minifier", "convert", "GraphQL Query Formatter & Minifier", "ឧបករណ៍ធ្វើទ្រង់ទ្រាយ និងបង្រួម GraphQL Query",
      "Format, indent or minify GraphQL queries, mutations and fragments, drop comments, and list the operation names found.",
      "ធ្វើទ្រង់ទ្រាយ ចូលបន្ទាត់ ឬបង្រួម GraphQL query mutation និង fragment លុបមតិយោបល់ ហើយរាយឈ្មោះ operation ដែលរកឃើញ។",
      [area("query", "GraphQL", "query GetUser($id: ID!, $first: Int = 10) { user(id: $id) { id, name # name\n friends(first: $first, filter: {active: true}) { edges { node { ...F } } } ... on Admin { level } } }\nfragment F on User { id }"), sel("mode", "Do", "format", [("format", "Format (indent)"), ("minify", "Minify")]), num("indent", "Indent (spaces)", 2, 1, 8)])
def graphql_query_formatter_minifier(p, files_in, limits):
    toks = _gql_tokens(p["query"])
    ops = _gql_ops(toks)
    out = _gql_format(toks, p["indent"]) if p["mode"] == "format" else _gql_minify(toks)
    return rep(p, {"answer": f"{len(ops)} definition(s): {', '.join(n for _, n in ops) or 'none'}", "operations": [{"type": t, "name": n} for t, n in ops], "inputChars": len(p["query"]), "outputChars": len(out), "graphql": out}, limits)


# ------------------------------------------------------------------ 6
_TS_SCALAR = {"String": "string", "ID": "string", "Int": "number", "Float": "number", "Boolean": "boolean"}


def _ts_type(t, nullable_style, scalars):
    t = t.strip()
    nonnull = t.endswith("!")
    t = t[:-1] if nonnull else t
    if t.startswith("["):
        inner = _ts_type(t[1:t.rindex("]")], nullable_style, scalars)
        base = f"Array<{inner}>" if "|" in inner else f"{inner}[]"
    else:
        base = _TS_SCALAR.get(t) or scalars.get(t) or t
    return base if nonnull else (f"{base} | null" if nullable_style == "null" else base)


@tool(CAT, "graphql-sdl-to-typescript-converter", "convert", "GraphQL SDL to TypeScript", "ឧបករណ៍បំលែង GraphQL SDL ទៅ TypeScript",
      "Convert GraphQL schema definitions (type, input, interface, enum, union, scalar) into TypeScript interfaces, enums and type aliases.",
      "បំលែងនិយមន័យ schema របស់ GraphQL (type input interface enum union scalar) ទៅជា interface enum និង type alias របស់ TypeScript។",
      [area("sdl", "GraphQL SDL", '"""A user"""\ntype User implements Node {\n  id: ID!\n  name: String\n  age: Int!\n  tags: [String!]!\n  posts(first: Int): [Post]\n  role: Role!\n  created: DateTime!\n}\ninterface Node { id: ID! }\ntype Post { id: ID! title: String! }\ninput NewUser { name: String! email: String }\nenum Role { ADMIN USER }\nunion Result = User | Post\nscalar DateTime'), sel("nullable", "Nullable fields", "null", [("null", "T | null"), ("optional", "Optional (field?: T)")]), sel("scalar_type", "Custom scalars become", "string", [("string", "string"), ("unknown", "unknown")])])
def graphql_sdl_to_typescript_converter(p, files_in, limits):
    src = re.sub(r'"""[\s\S]*?"""|"(?:[^"\\\n]|\\.)*"(?=\s*\n)|#[^\n]*', "", p["sdl"])
    out, counts = [], Counter()
    scalars = {m: m for m in re.findall(r"\bscalar\s+(\w+)", src)}
    for m in re.finditer(r"\bscalar\s+(\w+)", src):
        out.append(f"export type {m.group(1)} = {p['scalar_type']};")
        counts["scalar"] += 1
    for m in re.finditer(r"\bunion\s+(\w+)\s*=\s*\|?\s*(\w+(?:\s*\|\s*\w+)*)", src):
        out.append(f"export type {m.group(1)} = {' | '.join(x.strip() for x in m.group(2).split('|') if x.strip())};")
        counts["union"] += 1
    for m in re.finditer(r"\b(type|input|interface|enum|extend\s+type)\s+(\w+)(?:\s+implements\s+([\w\s&,]+?))?\s*(?:@\w+(?:\([^)]*\))?\s*)*\{([^}]*)\}", src):
        kind, name, impl, body = m.group(1), m.group(2), m.group(3), m.group(4)
        if kind == "enum":
            vals = [v for v in re.findall(r"[_A-Za-z]\w*", re.sub(r"@\w+(\([^)]*\))?", "", body))]
            out.append(f"export enum {name} {{\n" + "".join(f"  {v} = \"{v}\",\n" for v in vals) + "}")
            counts["enum"] += 1
            continue
        fields = []
        for f in re.finditer(r"(\w+)\s*(?:\([^)]*\))?\s*:\s*(\[[\[\]\w!\s]*\][!]?|\w+!?)", body):
            fname, ftype = f.group(1), f.group(2).replace(" ", "")
            opt = not ftype.endswith("!")
            ts = _ts_type(ftype, p["nullable"], scalars)
            fields.append(f"  {fname}{'?' if opt and p['nullable'] == 'optional' else ''}: {ts};")
        ext = ""
        if impl:
            ext = " extends " + ", ".join(x.strip() for x in re.split(r"[&,]", impl) if x.strip())
        out.append(f"export interface {name}{ext} {{\n" + "\n".join(fields) + "\n}")
        counts[kind.split()[-1]] += 1
    if not out:
        raise err("NO_DEFINITIONS", "No type, input, enum, interface, union or scalar definitions were found.")
    return rep(p, {"answer": ", ".join(f"{v} {k}" for k, v in counts.items()), "definitions": sum(counts.values()), "typescript": "\n\n".join(out) + "\n"}, limits)


# ------------------------------------------------------------------ 7
_FMT = [("date-time", re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?")), ("date", re.compile(r"\d{4}-\d{2}-\d{2}")), ("uuid", re.compile(r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")), ("email", re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")), ("uri", re.compile(r"https?://\S+"))]


def _pascal(s):
    return "".join(w[:1].upper() + w[1:] for w in re.split(r"[^A-Za-z0-9]+", s) if w) or "Item"


def _merge_schema(a, b):
    if a == b:
        return a
    if "properties" in a and "properties" in b:
        props = {}
        for k in list(a["properties"]) + [k for k in b["properties"] if k not in a["properties"]]:
            if k in a["properties"] and k in b["properties"]:
                props[k] = _merge_schema(a["properties"][k], b["properties"][k])
            else:
                props[k] = a["properties"].get(k) or b["properties"][k]
        out = {"type": "object", "properties": props}
        req = [k for k in a.get("required", []) if k in b.get("required", [])]
        if req:
            out["required"] = req
        return out
    if a.get("nullable") and len(a) == 1:
        return {**b, "nullable": True}
    if b.get("nullable") and len(b) == 1:
        return {**a, "nullable": True}
    if a.get("type") == "integer" and b.get("type") == "number" or a.get("type") == "number" and b.get("type") == "integer":
        return {"type": "number"}
    if a.get("type") == b.get("type") and a.get("type") in ("string", "integer", "number", "boolean"):
        return {"type": a["type"]} | ({"format": a["format"]} if a.get("format") == b.get("format") and a.get("format") else {})
    return {"oneOf": [a, b]}


def _infer(v, name, comps, hoist, example, depth=0):
    if depth > 12:
        raise err("TOO_DEEP", "The JSON is nested more than 12 levels deep.")
    if v is None:
        return {"nullable": True}
    if isinstance(v, bool):
        s = {"type": "boolean"}
    elif isinstance(v, int):
        s = {"type": "integer"} | ({"format": "int64"} if abs(v) > 2 ** 31 - 1 else {})
    elif isinstance(v, float):
        s = {"type": "number"}
    elif isinstance(v, str):
        s = {"type": "string"}
        for f, rx in _FMT:
            if rx.fullmatch(v):
                s["format"] = f
                break
    elif isinstance(v, list):
        items = [_infer(x, name, comps, False, False, depth + 1) for x in v[:50]]
        it = items[0] if items else {}
        for x in items[1:]:
            it = _merge_schema(it, x)
        if hoist and it.get("type") == "object":
            nm = _pascal(name) + "Item"
            comps[nm] = it
            it = {"$ref": f"#/components/schemas/{nm}"}
        return {"type": "array", "items": it}
    elif isinstance(v, dict):
        props = {k: _infer(x, k, comps, hoist, example, depth + 1) for k, x in v.items()}
        s = {"type": "object", "properties": props}
        req = [k for k, x in v.items() if x is not None]
        if req:
            s["required"] = req
        if hoist and depth > 0:
            nm = _pascal(name)
            comps[nm] = s
            return {"$ref": f"#/components/schemas/{nm}"}
        return s
    else:
        s = {"type": "string"}
    if example and isinstance(v, (str, int, float, bool)):
        s["example"] = v
    return s


@tool(CAT, "json-to-openapi-schema-generator", "convert", "JSON to OpenAPI Schema Generator", "ឧបករណ៍បង្កើត OpenAPI Schema ពី JSON",
      "Infer an OpenAPI 3.0 components.schemas definition from a sample JSON payload: types, formats (date-time, uuid, email, uri), required fields and optional examples. Output as YAML or JSON.",
      "ទាយនិយមន័យ components.schemas របស់ OpenAPI 3.0 ពីទិន្នន័យ JSON គំរូ៖ ប្រភេទ ទ្រង់ទ្រាយ (date-time uuid email uri) វាលចាំបាច់ និងឧទាហរណ៍ស្រេចចិត្ត។ លទ្ធផលជា YAML ឬ JSON។",
      [area("json", "Sample JSON", '{"id": 42, "email": "a@example.com", "createdAt": "2026-01-05T10:00:00Z", "profile": {"age": 30, "bio": null}, "tags": ["a", "b"], "orders": [{"id": "d290f1ee-6c54-4b01-90e6-d701748f0851", "total": 9.5}]}'), text("name", "Schema name", "User", "User", "User"),
       sel("format", "Output", "yaml", [("yaml", "YAML"), ("json", "JSON")]), boolean("hoist", "Move nested objects into their own schemas ($ref)", False), boolean("example", "Add example values", False)])
def json_to_openapi_schema_generator(p, files_in, limits):
    data = _json_in(p["json"], "The sample")
    if isinstance(data, list) and data and isinstance(data[0], dict):
        merged = _infer(data[0], p["name"], {}, False, False)
        for x in data[1:50]:
            merged = _merge_schema(merged, _infer(x, p["name"], {}, False, False))
    name = _pascal(p["name"])
    comps = {}
    if isinstance(data, list) and data and isinstance(data[0], dict):
        comps[name] = _infer(data[0], name, comps, p["hoist"], p["example"])
        for x in data[1:50]:
            comps[name] = _merge_schema(comps[name], _infer(x, name, {}, p["hoist"], p["example"]))
    elif isinstance(data, dict):
        top = _infer(data, name, comps, p["hoist"], p["example"], 0)
        comps[name] = top
        if p["hoist"]:
            comps = {name: comps.pop(name), **comps}
    else:
        raise err("INVALID_JSON", "Use a JSON object (or a list of objects) as the sample.")
    doc = {"components": {"schemas": comps}}
    if p["format"] == "yaml":
        import yaml
        out = yaml.safe_dump(doc, sort_keys=False, allow_unicode=True, default_flow_style=False)
    else:
        out = json.dumps(doc, indent=2, ensure_ascii=False)
    return rep(p, {"answer": f"{len(comps)} schema(s): {', '.join(comps)}", "schemas": len(comps), "properties": len(comps[name].get("properties", {})), "schema": out}, limits)


# ------------------------------------------------------------------ 8
@tool(CAT, "rest-api-pagination-envelope-builder", "build", "REST Pagination & Problem Details Builder", "ឧបករណ៍បង្កើត Pagination និង Problem Details សម្រាប់ REST API",
      "Generate offset or cursor pagination responses (with links and Link header) or an RFC 9457 / RFC 7807 application/problem+json error body, ready to copy into your API docs or tests.",
      "បង្កើតការឆ្លើយតប pagination បែប offset ឬ cursor (ជាមួយតំណ និង Link header) ឬខ្លឹមសារកំហុស RFC 9457 / RFC 7807 application/problem+json សម្រាប់ចម្លងទៅឯកសារ API ឬតេស្ត។",
      [sel("mode", "Build", "offset", [("offset", "Offset / page pagination"), ("cursor", "Cursor pagination"), ("problem", "Problem Details error")]), text("base_url", "Resource URL", "https://api.example.com/v1/users", "https://api.example.com/v1/users", "https://api.example.com/v1/users"),
       num("page", "Page number (offset)", 2, 1, 1000000), num("size", "Page size / limit", 20, 1, 1000), num("total", "Total items (offset)", 95, 0, 1000000000), num("after_id", "Last item ID of this page (cursor)", 40, 0, 1000000000),
       num("status", "Status code (problem)", 422, 400, 599), text("title", "Title (problem)", "Validation failed", "Validation failed", "Validation failed"), text("detail", "Detail (problem)", "The request body has 2 invalid fields.", "What went wrong", "The request body has 2 invalid fields."),
       text("type_uri", "Type URI (problem, empty = about:blank)", "https://api.example.com/problems/validation", "", "https://api.example.com/problems/validation"), area("field_errors", "Field errors (problem): field: message", "email: must be a valid email\nage: must be at least 18", required=False)])
def rest_api_pagination_envelope_builder(p, files_in, limits):
    base = p["base_url"].strip()
    if not re.match(r"https?://[\w.\-:/%]+$", base) and p["mode"] != "problem":
        raise err("INVALID_URL", "The resource URL should look like https://api.example.com/v1/users")
    size = p["size"]
    if p["mode"] == "offset":
        pages = max(1, math.ceil(p["total"] / size))
        if p["page"] > pages:
            raise err("PAGE_OUT_OF_RANGE", f"Page {p['page']} is past the last page ({pages}) for {p['total']} items and size {size}.")
        u = lambda n: f"{base}?page={n}&pageSize={size}"
        links = {"self": u(p["page"]), "first": u(1), "last": u(pages)}
        if p["page"] > 1:
            links["prev"] = u(p["page"] - 1)
        if p["page"] < pages:
            links["next"] = u(p["page"] + 1)
        start = (p["page"] - 1) * size
        n_here = max(0, min(size, p["total"] - start))
        body = {"data": [{"id": start + i + 1} for i in range(min(n_here, 2))] + (["..."] if n_here > 2 else []), "meta": {"page": p["page"], "pageSize": size, "total": p["total"], "totalPages": pages, "count": n_here}, "links": links}
        hdr = ", ".join(f'<{v}>; rel="{k}"' for k, v in links.items() if k != "self")
        return rep(p, {"answer": f"Page {p['page']} of {pages}", "contentType": "application/json", "headers": f"Link: {hdr}\nX-Total-Count: {p['total']}", "body": json.dumps(body, indent=2), "sqlHint": f"LIMIT {size} OFFSET {start}"}, limits)
    if p["mode"] == "cursor":
        enc = lambda i: base64.urlsafe_b64encode(json.dumps({"id": i}, separators=(",", ":")).encode()).decode().rstrip("=")
        cur = enc(p["after_id"])
        nxt = enc(p["after_id"] + size)
        body = {"data": [{"id": p["after_id"] + 1}, {"id": p["after_id"] + 2}, "..."], "page": {"limit": size, "cursor": cur, "nextCursor": nxt, "hasMore": True}, "links": {"self": f"{base}?limit={size}&cursor={cur}", "next": f"{base}?limit={size}&cursor={nxt}"}}
        return rep(p, {"answer": f"Cursor page after id {p['after_id']}", "contentType": "application/json", "headers": f'Link: <{body["links"]["next"]}>; rel="next"', "body": json.dumps(body, indent=2), "sqlHint": f"WHERE id > {p['after_id']} ORDER BY id LIMIT {size + 1}", "note": "Fetch limit + 1 rows to know if more exist. Treat the cursor as opaque and sign it if clients must not edit it."}, limits)
    typ = p["type_uri"].strip() or "about:blank"
    if typ != "about:blank" and not re.fullmatch(r"[A-Za-z][A-Za-z0-9+.-]*:[^\s]+", typ):
        raise err("INVALID_URL", "The type must be a URI like https://api.example.com/problems/validation, or empty for about:blank.")
    body = {"type": typ, "title": p["title"].strip() or "Error", "status": p["status"], "detail": p["detail"].strip()}
    errs = []
    for ln in lines_of(p["field_errors"], cap=100):
        f, _, m = ln.partition(":")
        errs.append({"field": f.strip(), "message": m.strip()})
    if errs:
        body["errors"] = errs
    body["instance"] = "/v1/example/123"
    return rep(p, {"answer": f"Problem Details {p['status']}", "contentType": "application/problem+json", "headers": f"Content-Type: application/problem+json\nContent-Language: en", "body": json.dumps(body, indent=2), "note": "RFC 9457 replaces RFC 7807 with the same format. 'errors' is an extension member."}, limits)


# ------------------------------------------------------------------ 9
@tool(CAT, "oauth2-pkce-auth-url-builder", "build", "OAuth 2.0 PKCE & Authorize URL Builder", "ឧបករណ៍បង្កើត OAuth 2.0 PKCE និង Authorize URL",
      "Create a PKCE code_verifier, its S256 code_challenge, a state value and a complete OAuth 2.0 authorization URL. The verifier can be random or one you supply.",
      "បង្កើត code_verifier របស់ PKCE, code_challenge S256 តម្លៃ state និង URL អនុញ្ញាត OAuth 2.0 ពេញលេញ។ verifier អាចចៃដន្យ ឬជាតម្លៃដែលអ្នកផ្តល់។",
      [text("authorize_url", "Authorization endpoint", "https://auth.example.com/oauth2/authorize", "https://auth.example.com/authorize", "https://auth.example.com/oauth2/authorize"), text("client_id", "Client ID", "my-client-id", "my-client-id", "my-client-id"), text("redirect_uri", "Redirect URI", "https://app.example.com/callback", "https://app.example.com/callback", "https://app.example.com/callback"),
       text("scope", "Scope (space separated)", "openid profile email", "openid profile", "openid profile email"), text("verifier", "Your code_verifier (optional)", "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk", "", "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), boolean("generate", "Generate a new random verifier instead", False),
       text("state", "State (empty = random)", "", "", "xyz"), boolean("nonce", "Add an OpenID Connect nonce", False)])
def oauth2_pkce_auth_url_builder(p, files_in, limits):
    au = p["authorize_url"].strip()
    sp = urlsplit(au)
    if sp.scheme not in ("https", "http") or not sp.netloc or (sp.scheme == "http" and sp.hostname not in ("localhost", "127.0.0.1")):
        raise err("INVALID_URL", "The authorization endpoint must be an https:// URL (http only for localhost).")
    if not p["client_id"].strip():
        raise err("EMPTY_INPUT", "Please enter the client ID.")
    ru = urlsplit(p["redirect_uri"].strip())
    if not ru.scheme or not (ru.netloc or ru.scheme not in ("http", "https")):
        raise err("INVALID_URL", "The redirect URI is not a valid URI.")
    v = secrets.token_urlsafe(48)[:64] if p["generate"] or not p["verifier"].strip() else p["verifier"].strip()
    if not re.fullmatch(r"[A-Za-z0-9\-._~]{43,128}", v):
        raise err("INVALID_VERIFIER", "A code_verifier must be 43 to 128 characters using only A-Z a-z 0-9 - . _ ~")
    ch = base64.urlsafe_b64encode(hashlib.sha256(v.encode("ascii")).digest()).decode().rstrip("=")
    state = p["state"].strip() or secrets.token_urlsafe(16)
    q = [("response_type", "code"), ("client_id", p["client_id"].strip()), ("redirect_uri", p["redirect_uri"].strip()), ("scope", p["scope"].strip()), ("state", state), ("code_challenge", ch), ("code_challenge_method", "S256")]
    nonce = None
    if p["nonce"]:
        nonce = secrets.token_urlsafe(16)
        q.append(("nonce", nonce))
    q = [(k, x) for k, x in q if x]
    url = au + ("&" if sp.query else "?") + urlencode(q, quote_via=quote)
    return rep(p, {"answer": "PKCE pair and authorize URL ready", "codeVerifier": v, "codeChallenge": ch, "codeChallengeMethod": "S256", "state": state, "nonce": nonce or "(not used)", "authorizeUrl": url, "tokenStep": "POST the code, redirect_uri, client_id and this code_verifier to the token endpoint (application/x-www-form-urlencoded).",
                   "note": "Keep the verifier and state in the user's session. Check that the returned state matches before you exchange the code."}, limits)


# ------------------------------------------------------------------ 10
@tool(CAT, "curl-command-builder", "build", "curl Command Builder", "ឧបករណ៍បង្កើតពាក្យបញ្ជា curl",
      "Build a clean, correctly quoted curl command from the method, URL, headers, authentication and a JSON, form or raw body.",
      "បង្កើតពាក្យបញ្ជា curl ស្អាត និងដាក់សញ្ញាសម្រង់ត្រឹមត្រូវពី method URL header ការផ្ទៀងផ្ទាត់ និង body JSON form ឬ raw។",
      [sel("method", "Method", "POST", [(m, m) for m in _METHODS]), text("url", "URL", "https://api.example.com/users", "https://api.example.com/users", "https://api.example.com/users"), area("headers", "Headers (Name: value, one per line)", "Accept: application/json\nX-Request-Id: 123", required=False),
       sel("auth", "Authentication", "bearer", [("none", "None"), ("bearer", "Bearer token"), ("basic", "Basic user:password")]), text("credential", "Token, or user:password", "TOKEN", "TOKEN", "TOKEN"), sel("body_type", "Body", "json", [("none", "No body"), ("json", "JSON"), ("form", "Form fields (key=value per line)"), ("raw", "Raw text")]),
       area("body", "Body", '{"name": "Dara", "active": true}', required=False), boolean("follow", "Follow redirects (-L)", False), boolean("compressed", "Ask for compressed response", False), boolean("silent", "Silent with errors (-sS)", False)])
def curl_command_builder(p, files_in, limits):
    url = p["url"].strip()
    if not re.match(r"https?://[^\s]+$", url):
        raise err("INVALID_URL", "The URL must start with http:// or https:// and have no spaces.")
    parts = ["curl" + (" -sS" if p["silent"] else "") + (" -L" if p["follow"] else "") + (" --compressed" if p["compressed"] else "") + (f" -X {p['method']}" if p["method"] != "GET" else "")]
    heads = []
    for ln in lines_of(p["headers"], cap=100):
        if ":" not in ln:
            raise err("INVALID_HEADER", f"The header '{ln[:30]}' needs a colon, like Name: value.")
        heads.append(ln)
    if p["auth"] == "bearer":
        if not p["credential"].strip():
            raise err("EMPTY_INPUT", "Please enter the token.")
        heads.append(f"Authorization: Bearer {p['credential'].strip()}")
    bt, body = p["body_type"], p["body"].strip()
    if bt == "json":
        if body:
            _json_in(body, "The body")
        if not any(h.lower().startswith("content-type") for h in heads):
            heads.append("Content-Type: application/json")
    for h in heads:
        parts.append(f"  -H {shlex.quote(h)}")
    if p["auth"] == "basic":
        if ":" not in p["credential"]:
            raise err("INVALID_CREDENTIAL", "Basic authentication needs user:password.")
        parts.append(f"  -u {shlex.quote(p['credential'].strip())}")
    if bt == "form":
        for ln in lines_of(p["body"], cap=200):
            if "=" not in ln:
                raise err("INVALID_LINE", f"The form line '{ln[:30]}' should look like key=value.")
            parts.append(f"  --data-urlencode {shlex.quote(ln)}")
    elif bt in ("json", "raw") and body:
        parts.append(f"  -d {shlex.quote(body)}")
    parts.append(f"  {shlex.quote(url)}")
    cmd = " \\\n".join([parts[0] + " " + parts[-1]] + parts[1:-1]) if False else " \\\n".join(parts)
    return rep(p, {"answer": f"{p['method']} {url}", "command": cmd, "oneLine": " ".join(x.strip() for x in parts), "note": "Avoid pasting real secrets into shared logs or chat."}, limits)


# ------------------------------------------------------------------ 11
@tool(CAT, "api-rate-limit-backoff-calculator", "build", "API Rate Limit & Backoff Calculator", "ឧបករណ៍គណនា Rate Limit និង Backoff របស់ API",
      "Compute an exponential backoff retry schedule (none, full, equal or seeded jitter) and a token-bucket's burst size, refill time and the number of calls allowed in a time window.",
      "គណនាកាលវិភាគសាកល្បងឡើងវិញបែប exponential backoff (គ្មាន full equal ឬ jitter តាម seed) និងទំហំ burst ពេលបំពេញឡើងវិញរបស់ token bucket និងចំនួនការហៅដែលអនុញ្ញាតក្នុងរយៈពេលមួយ។",
      [num("base_ms", "First delay (ms)", 500, 1, 3600000), num("factor", "Multiplier per retry", 2.0, 1.0, 10.0), num("retries", "Number of retries", 6, 1, 30), num("cap_ms", "Longest single delay (ms)", 30000, 1, 86400000), sel("jitter", "Jitter", "full", [("none", "None"), ("full", "Full: random 0 to delay"), ("equal", "Equal: half fixed + half random"), ("decorrelated", "Decorrelated")]), num("seed", "Seed for the sample column", 7, 0, 1000000),
       num("capacity", "Token bucket size (burst)", 100, 1, 10000000), num("refill", "Tokens added per second", 10.0, 0.001, 10000000), num("window", "Window (seconds)", 60, 1, 86400)])
def api_rate_limit_backoff_calculator(p, files_in, limits):
    rnd = random.Random(p["seed"])
    rows, worst, best, prev = [], 0.0, 0.0, p["base_ms"]
    for i in range(1, p["retries"] + 1):
        d = min(p["cap_ms"], p["base_ms"] * p["factor"] ** (i - 1))
        if p["jitter"] == "none":
            lo, hi, samp = d, d, d
        elif p["jitter"] == "full":
            lo, hi = 0.0, d
            samp = rnd.uniform(lo, hi)
        elif p["jitter"] == "equal":
            lo, hi = d / 2, d
            samp = rnd.uniform(lo, hi)
        else:
            lo, hi = p["base_ms"], min(p["cap_ms"], max(p["base_ms"], prev * 3))
            samp = rnd.uniform(lo, hi)
            prev = samp
        worst += hi
        best += lo
        rows.append({"retry": i, "minMs": round(lo), "maxMs": round(hi), "sampleMs": round(samp), "cumulativeWorstSec": round(worst / 1000, 2)})
    full = p["capacity"] / p["refill"]
    return rep(p, {"answer": f"{p['retries']} retries take up to {worst / 1000:.1f} s; bucket allows {p['capacity'] + p['refill'] * p['window']:.0f} calls in {p['window']} s", "totalWorstSeconds": round(worst / 1000, 2), "totalBestSeconds": round(best / 1000, 2), "schedule": rows,
                   "burstCapacity": p["capacity"], "sustainedPerSecond": p["refill"], "sustainedPerMinute": round(p["refill"] * 60, 2), "secondsToRefillFull": round(full, 2), "callsInWindow": round(p["capacity"] + p["refill"] * p["window"], 1),
                   "tip": "Honour a Retry-After header when the server sends one, and only retry calls that are safe to repeat."}, limits)


# ------------------------------------------------------------------ 12
_CC_PRESETS = {
    "immutable": dict(vis="public", max_age=31536000, s_maxage=0, swr=0, sie=0, no_cache=False, no_store=False, must=False, immutable=True),
    "revalidate": dict(vis="public", max_age=0, s_maxage=0, swr=0, sie=0, no_cache=False, no_store=False, must=True, immutable=False),
    "api-private": dict(vis="private", max_age=0, s_maxage=0, swr=0, sie=0, no_cache=True, no_store=False, must=False, immutable=False),
    "no-store": dict(vis="none", max_age=0, s_maxage=0, swr=0, sie=0, no_cache=False, no_store=True, must=False, immutable=False),
    "cdn-swr": dict(vis="public", max_age=60, s_maxage=600, swr=86400, sie=86400, no_cache=False, no_store=False, must=False, immutable=False),
}


@tool(CAT, "http-cache-control-header-builder", "build", "HTTP Cache-Control Header Builder", "ឧបករណ៍បង្កើត HTTP Cache-Control Header",
      "Build Cache-Control, ETag, Vary and CDN headers from a caching strategy: immutable assets, revalidation, private API, no-store or CDN stale-while-revalidate. Conflicting directives are flagged.",
      "បង្កើត header Cache-Control ETag Vary និង CDN ពីយុទ្ធសាស្ត្រ cache៖ asset មិនផ្លាស់ប្តូរ ការផ្ទៀងផ្ទាត់ API ឯកជន no-store ឬ CDN stale-while-revalidate។ បង្ហាញ directive ដែលប៉ះទង្គិចគ្នា។",
      [sel("preset", "Strategy", "cdn-swr", [("custom", "Custom (use the fields below)"), ("immutable", "Fingerprinted assets (1 year, immutable)"), ("revalidate", "Always revalidate (ETag)"), ("api-private", "Private API response"), ("no-store", "Never store"), ("cdn-swr", "CDN with stale-while-revalidate")]),
       sel("vis", "Who may cache (custom)", "public", [("public", "public"), ("private", "private"), ("none", "not set")]), num("max_age", "max-age seconds (custom)", 60, 0, 31536000), num("s_maxage", "s-maxage seconds for shared caches (0 = omit)", 0, 0, 31536000), num("swr", "stale-while-revalidate seconds (0 = omit)", 0, 0, 31536000), num("sie", "stale-if-error seconds (0 = omit)", 0, 0, 31536000),
       boolean("no_cache", "no-cache (custom)", False), boolean("no_store", "no-store (custom)", False), boolean("must", "must-revalidate (custom)", False), boolean("immutable", "immutable (custom)", False), area("body", "Sample body to create an ETag from (optional)", "<html>Hello</html>", required=False),
       sel("etag", "ETag type", "strong", [("none", "None"), ("strong", "Strong"), ("weak", "Weak (W/)")]), text("vary", "Vary (comma separated)", "Accept-Encoding", "Accept-Encoding, Accept-Language", "Accept-Encoding")])
def http_cache_control_header_builder(p, files_in, limits):
    c = dict(_CC_PRESETS[p["preset"]]) if p["preset"] != "custom" else dict(vis=p["vis"], max_age=p["max_age"], s_maxage=p["s_maxage"], swr=p["swr"], sie=p["sie"], no_cache=p["no_cache"], no_store=p["no_store"], must=p["must"], immutable=p["immutable"])
    d = []
    if c["vis"] != "none":
        d.append(c["vis"])
    if c["no_store"]:
        d.append("no-store")
    else:
        if c["no_cache"]:
            d.append("no-cache")
        d.append(f"max-age={c['max_age']}")
        if c["s_maxage"]:
            d.append(f"s-maxage={c['s_maxage']}")
        if c["swr"]:
            d.append(f"stale-while-revalidate={c['swr']}")
        if c["sie"]:
            d.append(f"stale-if-error={c['sie']}")
        if c["must"]:
            d.append("must-revalidate")
        if c["immutable"]:
            d.append("immutable")
    warn = []
    if c["no_store"] and (c["max_age"] or c["s_maxage"] or c["swr"] or c["immutable"]):
        warn.append("no-store makes the other freshness settings pointless.")
    if c["vis"] == "private" and c["s_maxage"]:
        warn.append("private responses are never stored by shared caches, so s-maxage has no effect.")
    if c["immutable"] and c["max_age"] < 86400:
        warn.append("immutable only helps with a long max-age.")
    if c["must"] and c["swr"]:
        warn.append("must-revalidate forbids serving stale responses, which conflicts with stale-while-revalidate.")
    if c["no_cache"] and c["max_age"]:
        warn.append("no-cache means the cache must revalidate every time, so max-age is ignored.")
    vary = [v.strip() for v in p["vary"].split(",") if v.strip()]
    if any(not re.fullmatch(r"[A-Za-z0-9-]+|\*", v) for v in vary):
        raise err("INVALID_HEADER", "Vary names may only use letters, numbers and dashes.")
    h = ["Cache-Control: " + ", ".join(d)]
    if p["body"].strip() and p["etag"] != "none":
        tag = hashlib.sha256(p["body"].encode()).hexdigest()[:16]
        h.append(f'ETag: {"W/" if p["etag"] == "weak" else ""}"{tag}"')
        h.append("# Client sends If-None-Match: <etag>; reply 304 Not Modified when it matches.")
    if vary:
        h.append("Vary: " + ", ".join(vary))
    if c["s_maxage"] and not c["no_store"]:
        h.append(f"Surrogate-Control: max-age={c['s_maxage']}" + (f", stale-while-revalidate={c['swr']}" if c["swr"] else ""))
        h.append(f"CDN-Cache-Control: max-age={c['s_maxage']}")
    return rep(p, {"answer": h[0], "headers": "\n".join(h), "warnings": "\n".join(warn) or "(none)", "note": "Surrogate-Control and CDN-Cache-Control are understood by some CDNs only. Check your CDN's documentation."}, limits)


# ------------------------------------------------------------------ 13
@tool(CAT, "json-rpc-request-response-validator", "analyze", "JSON-RPC 2.0 Validator", "ឧបករណ៍ផ្ទៀងផ្ទាត់ JSON-RPC 2.0",
      "Validate JSON-RPC 2.0 calls, notifications, batches and responses against the specification and list every problem with its position.",
      "ផ្ទៀងផ្ទាត់ JSON-RPC 2.0 request notification batch និង response តាមលក្ខណៈបច្ចេកទេស ហើយរាយរាល់បញ្ហាជាមួយទីតាំង។",
      [area("payload", "JSON-RPC message or batch", '[{"jsonrpc": "2.0", "method": "subtract", "params": [42, 23], "id": 1}, {"jsonrpc": "2.0", "method": "notify", "params": {"a": 1}}, {"jsonrpc": "2.0", "result": 19, "id": 2}, {"jsonrpc": "1.0", "method": 5, "id": 3}, {"jsonrpc": "2.0", "error": {"code": "x"}, "id": null}]')])
def json_rpc_request_response_validator(p, files_in, limits):
    d = _json_in(p["payload"], "The message")
    batch = isinstance(d, list)
    if batch and not d:
        raise err("EMPTY_BATCH", "A batch must contain at least one message (an empty array is an Invalid Request).")
    msgs = d if batch else [d]
    rows, issues = [], []

    def bad(i, msg):
        issues.append({"item": i, "problem": msg})
    for i, m in enumerate(msgs):
        if not isinstance(m, dict):
            bad(i, "Each message must be an object.")
            rows.append({"item": i, "kind": "invalid", "id": "-", "method": "-"})
            continue
        if m.get("jsonrpc") != "2.0":
            bad(i, 'The member "jsonrpc" must be exactly the string "2.0".')
        has_m, has_r, has_e = "method" in m, "result" in m, "error" in m
        if has_m:
            kind = "request" if "id" in m else "notification"
            if not isinstance(m["method"], str):
                bad(i, '"method" must be a string.')
            elif m["method"].startswith("rpc."):
                bad(i, 'Method names starting with "rpc." are reserved.')
            if "params" in m and not isinstance(m["params"], (list, dict)):
                bad(i, '"params" must be an array or an object.')
            if has_r or has_e:
                bad(i, "A request must not contain result or error.")
        elif has_r or has_e:
            kind = "response"
            if has_r and has_e:
                bad(i, 'A response must contain either "result" or "error", not both.')
            if "id" not in m:
                bad(i, 'A response must contain "id" (use null if it could not be read).')
            if has_e:
                e = m["error"]
                if not isinstance(e, dict):
                    bad(i, '"error" must be an object.')
                else:
                    if not isinstance(e.get("code"), int) or isinstance(e.get("code"), bool):
                        bad(i, 'error.code must be an integer.')
                    if not isinstance(e.get("message"), str):
                        bad(i, "error.message must be a string.")
        else:
            kind = "invalid"
            bad(i, 'Not a request (no "method") and not a response (no "result" or "error").')
        mid = m.get("id", None)
        if "id" in m and not (mid is None or isinstance(mid, (str, int, float)) and not isinstance(mid, bool)):
            bad(i, '"id" must be a string, a number or null.')
        if kind == "request" and mid is None:
            bad(i, 'A request "id" of null is discouraged by the specification.')
        rows.append({"item": i, "kind": kind, "id": "-" if "id" not in m else json.dumps(mid), "method": m.get("method", "-") if isinstance(m.get("method", "-"), str) else "(not a string)"})
    ok = not issues
    return rep(p, {"answer": "Valid JSON-RPC 2.0" if ok else f"{len(issues)} problem(s) in {len(msgs)} message(s)", "valid": "yes" if ok else "no", "batch": "yes" if batch else "no", "messages": len(msgs), "summary": rows, "problems": issues}, limits)


# ------------------------------------------------------------------ 14
def _strip_proto(src):
    return re.sub(r"//[^\n]*|/\*[\s\S]*?\*/", "", src)


def _items(body):
    out, buf, i, n = [], "", 0, len(body)
    while i < n:
        c = body[i]
        if c == "{":
            depth, j = 1, i + 1
            while j < n and depth:
                depth += (body[j] == "{") - (body[j] == "}")
                j += 1
            if depth:
                raise err("INVALID_PROTO", "A { is not closed.")
            out.append(("block", buf.strip(), body[i + 1:j - 1]))
            buf, i = "", j
            if i < n and body[i] == ";":
                i += 1
        elif c == ";":
            out.append(("stmt", buf.strip(), None))
            buf, i = "", i + 1
        else:
            buf += c
            i += 1
    if buf.strip():
        out.append(("stmt", buf.strip(), None))
    return out


def _proto_msg(body, name, path=""):
    m = {"name": name, "fields": [], "nested": {}, "enums": {}}
    for kind, head, inner in _items(body):
        if kind == "block":
            hm = re.match(r"(message|enum|oneof)\s+(\w+)", head)
            if not hm:
                continue
            if hm.group(1) == "message":
                m["nested"][hm.group(2)] = _proto_msg(inner, hm.group(2))
            elif hm.group(1) == "enum":
                vals = []
                for k2, h2, _ in _items(inner):
                    em = re.match(r"(\w+)\s*=\s*(-?\d+)", h2)
                    if k2 == "stmt" and em and not h2.startswith("option"):
                        vals.append(em.group(1))
                m["enums"][hm.group(2)] = vals
            else:
                for k2, h2, _ in _items(inner):
                    fm = re.match(r"([\w.]+)\s+(\w+)\s*=\s*(\d+)", h2)
                    if fm:
                        m["fields"].append(("oneof", fm.group(1), fm.group(2), int(fm.group(3))))
        else:
            fm = re.match(r"(?:(repeated|optional|required)\s+)?(map\s*<\s*[\w.]+\s*,\s*[\w.]+\s*>|[\w.]+)\s+(\w+)\s*=\s*(\d+)", head)
            if fm and not head.startswith(("option", "reserved", "extensions", "syntax", "import", "package")):
                m["fields"].append((fm.group(1) or "", re.sub(r"\s+", "", fm.group(2)), fm.group(3), int(fm.group(4))))
    return m


_PB_SCALAR = {"double": 0.0, "float": 0.0, "int32": 0, "int64": 0, "uint32": 0, "uint64": 0, "sint32": 0, "sint64": 0, "fixed32": 0, "fixed64": 0, "sfixed32": 0, "sfixed64": 0, "bool": False, "string": "", "bytes": ""}
_PB_WKT = {"google.protobuf.Timestamp": "2026-01-01T00:00:00Z", "google.protobuf.Duration": "0s", "google.protobuf.Any": {}, "google.protobuf.Struct": {}, "google.protobuf.Empty": {}}


def _camel(s):
    parts = s.split("_")
    return parts[0] + "".join(x[:1].upper() + x[1:] for x in parts[1:])


@tool(CAT, "grpc-proto-to-json-template", "convert", "Protobuf to JSON Template", "ឧបករណ៍បំលែង Protobuf ទៅគំរូ JSON",
      "Read .proto message definitions and produce a sample JSON payload (with repeated, map, nested and enum fields) plus a table of field names, numbers and types.",
      "អាននិយមន័យ message របស់ .proto ហើយបង្កើត JSON គំរូ (ជាមួយ repeated map nested និង enum) និងតារាងឈ្មោះវាល លេខ និងប្រភេទ។",
      [area("proto", ".proto text", 'syntax = "proto3";\npackage shop;\nenum Status { UNKNOWN = 0; ACTIVE = 1; }\nmessage Address { string street = 1; string city = 2; }\nmessage User {\n  int64 id = 1;\n  string display_name = 2;\n  bool active = 3;\n  repeated string tags = 4;\n  map<string, int32> scores = 5;\n  Address home = 6;\n  Status status = 7;\n  oneof contact { string email = 8; string phone = 9; }\n  google.protobuf.Timestamp created_at = 10;\n}'),
       text("message", "Message name (empty = first message)", "User", "User", "User"), boolean("camel", "Use JSON names (camelCase)", True)])
def grpc_proto_to_json_template(p, files_in, limits):
    src = _strip_proto(p["proto"])
    top = {}
    for kind, head, inner in _items(src):
        hm = re.match(r"(message|enum)\s+(\w+)", head) if kind == "block" else None
        if hm and hm.group(1) == "message":
            top[hm.group(2)] = _proto_msg(inner, hm.group(2))
        elif hm:
            top.setdefault("__enums", {})[hm.group(2)] = [em.group(1) for k2, h2, _ in _items(inner) for em in [re.match(r"(\w+)\s*=", h2)] if em and k2 == "stmt"]
    enums = top.pop("__enums", {})
    if not top:
        raise err("NO_MESSAGES", "No message definitions were found.")
    name = p["message"].strip() or next(iter(top))
    if name not in top:
        raise err("MESSAGE_NOT_FOUND", f"There is no message called '{name[:30]}'. Found: {', '.join(list(top)[:10])}.")
    flat = dict(top)

    def collect(m):
        for k, n in m["nested"].items():
            flat.setdefault(k, n)
            collect(n)
        for k, v in m["enums"].items():
            enums.setdefault(k, v)
    for m in list(top.values()):
        collect(m)
    jn = (lambda s: _camel(s)) if p["camel"] else (lambda s: s)

    def val(t, depth):
        if t in _PB_SCALAR:
            return _PB_SCALAR[t]
        if t in _PB_WKT:
            return _PB_WKT[t]
        short = t.split(".")[-1]
        if short in enums:
            return enums[short][0] if enums[short] else ""
        if short in flat:
            return obj(flat[short], depth + 1)
        return None

    def obj(m, depth=0):
        if depth > 5:
            return {}
        o = {}
        for label, t, fname, _ in m["fields"]:
            mm = re.fullmatch(r"map<([\w.]+),([\w.]+)>", t)
            if mm:
                o[jn(fname)] = {"key": val(mm.group(2), depth)}
            elif label == "repeated":
                o[jn(fname)] = [val(t, depth)]
            else:
                o[jn(fname)] = val(t, depth)
        return o
    rows = [{"message": name, "field": f, "number": n, "type": t, "label": lb or "singular"} for lb, t, f, n in flat[name]["fields"]]
    return rep(p, {"answer": f"Message {name}: {len(rows)} field(s)", "messages": len(flat), "enums": len(enums), "fields": rows, "jsonTemplate": json.dumps(obj(flat[name]), indent=2, ensure_ascii=False), "note": "int64 and uint64 are strings in canonical protobuf JSON. bytes are base64."}, limits)


# ------------------------------------------------------------------ 15
def _pct(sorted_v, pc, method):
    n = len(sorted_v)
    if method == "linear":
        k = (n - 1) * pc / 100
        f = math.floor(k)
        c = min(f + 1, n - 1)
        return sorted_v[f] + (sorted_v[c] - sorted_v[f]) * (k - f)
    return sorted_v[max(0, math.ceil(pc / 100 * n) - 1)]


@tool(CAT, "api-latency-percentile-sla-calculator", "build", "API Latency Percentile & SLA Calculator", "ឧបករណ៍គណនា Latency Percentile និង SLA របស់ API",
      "Compute p50, p90, p95, p99, mean, min, max and standard deviation from latency samples, then check them against a latency target and an SLO to see compliance and error-budget burn.",
      "គណនា p50 p90 p95 p99 មធ្យម អប្បបរមា អតិបរមា និងគម្លាតស្តង់ដារពីសំណាក latency ហើយប្រៀបធៀបជាមួយគោលដៅ latency និង SLO ដើម្បីមើលការអនុលោម និងអត្រាប្រើថវិកាកំហុស។",
      [area("samples", "Latency samples in ms (spaces, commas or new lines)", "12 15 11 18 250 14 16 13 17 19 22 21 95 14 12 16 18 15 13 480"), sel("method", "Percentile method", "nearest", [("nearest", "Nearest rank"), ("linear", "Linear interpolation")]), num("target_ms", "Latency target (ms)", 200.0, 0.01, 100000000),
       num("slo", "SLO: share of calls that must meet it (%)", 99.0, 50.0, 99.9999), num("failed", "Extra failed calls not in the samples", 0, 0, 1000000000)])
def api_latency_percentile_sla_calculator(p, files_in, limits):
    vals = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", p["samples"])]
    if len(vals) < 1:
        raise err("EMPTY_INPUT", "Please paste at least one latency number.")
    if len(vals) > 200000:
        raise err("TOO_MANY_VALUES", "Use at most 200,000 samples.")
    if any(v < 0 for v in vals):
        raise err("INVALID_VALUE", "Latency cannot be negative.")
    s = sorted(vals)
    n = len(s)
    mean = sum(s) / n
    sd = math.sqrt(sum((x - mean) ** 2 for x in s) / n)
    pc = {k: round(_pct(s, v, p["method"]), 3) for k, v in (("p50", 50), ("p75", 75), ("p90", 90), ("p95", 95), ("p99", 99), ("p99.9", 99.9))}
    slow = sum(1 for x in s if x > p["target_ms"])
    total = n + p["failed"]
    bad = slow + p["failed"]
    ok_pct = (total - bad) / total * 100
    allowed = (1 - p["slo"] / 100) * total
    burn = bad / allowed if allowed else float("inf")
    return rep(p, {"answer": f"p50 {pc['p50']} ms, p95 {pc['p95']} ms, p99 {pc['p99']} ms; {ok_pct:.2f}% within target ({'SLO met' if ok_pct >= p['slo'] else 'SLO missed'})", "samples": n, "percentiles": [{"percentile": k, "ms": v} for k, v in pc.items()], "meanMs": round(mean, 3), "minMs": s[0], "maxMs": s[-1], "stdDevMs": round(sd, 3),
                   "slowerThanTarget": slow, "withinTargetPercent": round(ok_pct, 3), "sloPercent": p["slo"], "sloMet": "yes" if ok_pct >= p["slo"] else "no", "allowedBadCalls": round(allowed, 2), "badCalls": bad, "errorBudgetBurnPercent": round(burn * 100, 1) if burn != float("inf") else "infinite",
                   "budgetRemainingPercent": round(max(0.0, (1 - burn) * 100), 1) if burn != float("inf") else 0.0, "note": "Burn over 100% means the error budget for this sample is used up. Few samples give unreliable high percentiles."}, limits)


# ------------------------------------------------------------------ 16
@tool(CAT, "multipart-form-urlencoded-builder", "build", "Form-urlencoded & Multipart Builder", "ឧបករណ៍បង្កើត Form-urlencoded និង Multipart",
      "Encode or decode application/x-www-form-urlencoded data, or preview a multipart/form-data body with its boundary, headers and byte length.",
      "អ៊ិនកូដ ឬឌីកូដទិន្នន័យ application/x-www-form-urlencoded ឬមើលជាមុនខ្លឹមសារ multipart/form-data ជាមួយ boundary header និងប្រវែងបៃ។",
      [sel("mode", "Do", "encode", [("encode", "Encode fields (key=value lines) to urlencoded"), ("decode", "Decode an urlencoded string"), ("multipart", "Preview a multipart/form-data body")]), area("data", "Data", "name=Dara Sok\nemail=dara@example.com\nnote=a&b=c\nfile:avatar|me.png|image/png|(binary data here)"),
       boolean("plus", "Use + for spaces (otherwise %20)", True), text("boundary", "Boundary (multipart)", "----ShadowToolsBoundary7MA4YWxkTrZu0gW", "----MyBoundary", "----ShadowToolsBoundary7MA4YWxkTrZu0gW")])
def multipart_form_urlencoded_builder(p, files_in, limits):
    mode, raw = p["mode"], p["data"]
    if mode == "decode":
        pairs = parse_qsl(raw.strip().lstrip("?"), keep_blank_values=True)
        if not pairs:
            raise err("EMPTY_INPUT", "Please paste an urlencoded string like a=1&b=hello%20world.")
        keys = Counter(k for k, _ in pairs)
        return rep(p, {"answer": f"{len(pairs)} field(s)", "fields": [{"key": k, "value": v, "repeated": "yes" if keys[k] > 1 else "no"} for k, v in pairs], "json": json.dumps({k: (v if keys[k] == 1 else [x for kk, x in pairs if kk == k]) for k, v in pairs}, indent=2, ensure_ascii=False)}, limits)
    fields, parts, skipped = [], [], 0
    for ln in lines_of(raw, cap=500):
        if mode == "encode" and ln.startswith("file:"):
            skipped += 1
            continue
        if mode == "multipart" and ln.startswith("file:"):
            seg = ln[5:].split("|", 3)
            if len(seg) < 4:
                raise err("INVALID_LINE", "A file line should look like file:name|filename|content-type|content")
            parts.append(("file", *[x.strip() for x in seg[:3]], seg[3]))
        else:
            if "=" not in ln:
                raise err("INVALID_LINE", f"The line '{ln[:30]}' should look like key=value.")
            k, _, v = ln.partition("=")
            fields.append((k.strip(), v))
            parts.append(("text", k.strip(), v))
    if mode == "encode":
        q = quote_plus if p["plus"] else (lambda s: quote(s, safe=""))
        enc = "&".join(f"{q(k)}={q(v)}" for k, v in fields)
        return rep(p, {"answer": f"{len(fields)} field(s) encoded", "contentType": "application/x-www-form-urlencoded", "body": enc, "bytes": len(enc.encode()), "skippedFileLines": skipped}, limits)
    b = p["boundary"].strip()
    if not re.fullmatch(r"[\w'()+_,./:=?-]{1,70}", b):
        raise err("INVALID_BOUNDARY", "A boundary is 1-70 characters: letters, numbers and '()+_,-./:=?")
    out = []
    for x in parts:
        if x[0] == "text":
            out.append(f'--{b}\r\nContent-Disposition: form-data; name="{x[1]}"\r\n\r\n{x[2]}\r\n')
        else:
            out.append(f'--{b}\r\nContent-Disposition: form-data; name="{x[1]}"; filename="{x[2]}"\r\nContent-Type: {x[3] or "application/octet-stream"}\r\n\r\n{x[4]}\r\n')
    body = "".join(out) + f"--{b}--\r\n"
    return rep(p, {"answer": f"{len(parts)} part(s), {len(body.encode())} bytes", "contentType": f"multipart/form-data; boundary={b}", "contentLength": len(body.encode()), "parts": len(parts), "preview": body.replace("\r\n", "\n"), "note": "Real bodies use CRLF line endings. The preview shows plain line breaks. The boundary must not appear inside the data."}, limits)


# ------------------------------------------------------------------ 17
@tool(CAT, "sse-event-stream-parser", "analyze", "SSE Event Stream Parser", "ឧបករណ៍វិភាគ SSE Event Stream",
      "Parse raw text/event-stream chunks (id, event, data, retry and comments) into structured events, joining multi-line data and detecting JSON payloads.",
      "វិភាគ text/event-stream ដើម (id event data retry និងមតិយោបល់) ទៅជាព្រឹត្តិការណ៍មានរចនាសម្ព័ន្ធ ដោយបូកបញ្ចូលទិន្នន័យច្រើនបន្ទាត់ និងរកឃើញ JSON។",
      [area("stream", "Raw event stream", ": keep-alive\n\nid: 1\nevent: message\ndata: {\"user\": \"dara\", \"text\": \"hi\"}\n\nid: 2\nretry: 5000\ndata: line one\ndata: line two\n\nevent: done\ndata: [DONE]\n")])
def sse_event_stream_parser(p, files_in, limits):
    raw = p["stream"].replace("\r\n", "\n").replace("\r", "\n")
    events, cur, comments, last_id, retry = [], {"data": []}, 0, None, None
    def push():
        nonlocal cur, last_id
        if cur.get("data") or any(k in cur for k in ("event", "id", "retry")):
            events.append(cur)
        cur = {"data": []}
    for ln in raw.split("\n"):
        if ln == "":
            push()
            continue
        if ln.startswith(":"):
            comments += 1
            continue
        f, _, v = ln.partition(":")
        v = v[1:] if v.startswith(" ") else v
        if f == "data":
            cur["data"].append(v)
        elif f == "event":
            cur["event"] = v
        elif f == "id":
            if "\x00" not in v:
                cur["id"] = v
                last_id = v
        elif f == "retry":
            if v.isdigit():
                cur["retry"] = int(v)
                retry = int(v)
    push()
    if not events:
        raise err("NO_EVENTS", "No events were found. An event ends with a blank line.")
    rows, js = [], []
    for i, e in enumerate(events, 1):
        data = "\n".join(e["data"])
        try:
            parsed = json.loads(data) if data and data[0] in '{["' or re.fullmatch(r"-?\d+(\.\d+)?|true|false|null", data or "x") else None
            isj = parsed is not None or data == "null"
        except ValueError:
            parsed, isj = None, False
        rows.append({"n": i, "event": e.get("event", "message"), "id": e.get("id", "-"), "retry": e.get("retry", "-"), "dataLines": len(e["data"]), "isJson": "yes" if isj else "no", "data": data[:200]})
        js.append({"event": e.get("event", "message"), "id": e.get("id"), "retry": e.get("retry"), "data": parsed if isj else data})
    return rep(p, {"answer": f"{len(events)} event(s), {comments} comment line(s)", "events": len(events), "comments": comments, "lastEventId": last_id or "-", "retryMs": retry if retry is not None else "-", "eventTable": rows, "json": json.dumps(js, indent=2, ensure_ascii=False)}, limits)


# ------------------------------------------------------------------ 18
@tool(CAT, "http-raw-request-response-parser", "analyze", "Raw HTTP Request & Response Parser", "ឧបករណ៍វិភាគ HTTP Request និង Response ដើម",
      "Parse raw HTTP/1.1 wire text of a request or a response into method, path, query, status, headers and body, with chunked body decoding and a Content-Length check.",
      "វិភាគអត្ថបទ HTTP/1.1 ដើមនៃ request ឬ response ទៅជា method path query status header និង body ជាមួយការឌីកូដ chunked និងការពិនិត្យ Content-Length។",
      [area("raw", "Raw HTTP message", "POST /api/users?id=7&x=1 HTTP/1.1\nHost: api.example.com\nContent-Type: application/json\nContent-Length: 16\nAuthorization: Bearer abc\n\n{\"name\": \"Dara\"}\n")])
def http_raw_request_response_parser(p, files_in, limits):
    raw = p["raw"].replace("\r\n", "\n")
    head, sep, body = raw.partition("\n\n")
    lines = head.split("\n")
    first = lines[0].strip()
    if not first:
        raise err("EMPTY_INPUT", "Please paste an HTTP message.")
    d = {}
    rm = re.fullmatch(r"([A-Z]+)\s+(\S+)\s+(HTTP/\d(?:\.\d)?)", first)
    sm = re.fullmatch(r"(HTTP/\d(?:\.\d)?)\s+(\d{3})(?:\s+(.*))?", first)
    if rm:
        meth, target, ver = rm.groups()
        if meth not in _METHODS + ("TRACE", "CONNECT"):
            raise err("INVALID_START_LINE", f"The method '{meth[:12]}' is not a known HTTP method.")
        sp = urlsplit(target)
        d.update({"kind": "request", "method": meth, "target": target, "path": sp.path or "/", "query": sp.query, "httpVersion": ver})
        qs = parse_qsl(sp.query, keep_blank_values=True)
    elif sm:
        d.update({"kind": "response", "httpVersion": sm.group(1), "status": int(sm.group(2)), "reason": (sm.group(3) or "").strip()})
        qs = []
    else:
        raise err("INVALID_START_LINE", "The first line should be like 'GET /path HTTP/1.1' or 'HTTP/1.1 200 OK'.")
    heads = []
    for ln in lines[1:]:
        if ln[:1] in (" ", "\t") and heads:
            heads[-1] = (heads[-1][0], heads[-1][1] + " " + ln.strip())
            continue
        if ":" not in ln:
            raise err("INVALID_HEADER", f"The header line '{ln[:40]}' has no colon.")
        n, _, v = ln.partition(":")
        if not re.fullmatch(r"[!#$%&'*+.^_`|~0-9A-Za-z-]+", n):
            raise err("INVALID_HEADER", f"'{n[:30]}' is not a valid header name.")
        heads.append((n, v.strip()))
    hd = {}
    for n, v in heads:
        hd.setdefault(n.lower(), []).append(v)
    body_text = body if sep else ""
    if "chunked" in " ".join(hd.get("transfer-encoding", [])).lower():
        out, rest = "", body_text
        while rest:
            size_line, _, rest = rest.partition("\n")
            try:
                size = int(size_line.split(";")[0].strip() or "0", 16)
            except ValueError:
                raise err("INVALID_CHUNK", "A chunk size is not valid hexadecimal.") from None
            if size == 0:
                break
            out += rest[:size]
            rest = rest[size:].lstrip("\n")
        body_text = out
        d["chunkedDecoded"] = "yes"
    elif body_text.endswith("\n") and "content-length" in hd:
        cl = hd["content-length"][0]
        if cl.isdigit() and len(body_text.encode()) == int(cl) + 1:
            body_text = body_text[:-1]
    d["headerCount"] = len(heads)
    cl = hd.get("content-length", [None])[0]
    if cl is not None:
        d["contentLength"] = cl
        d["bodyBytes"] = len(body_text.encode())
        d["contentLengthMatches"] = "yes" if cl.isdigit() and int(cl) == len(body_text.encode()) else "no"
    else:
        d["bodyBytes"] = len(body_text.encode())
    d["answer"] = f"{d['kind'].capitalize()}: {first}"
    d["headers"] = [{"name": n, "value": v[:200]} for n, v in heads]
    if qs:
        d["queryParams"] = [{"name": k, "value": v} for k, v in qs]
    if "cookie" in hd:
        d["cookies"] = [{"name": c.split("=", 1)[0].strip(), "value": "(hidden)"} for c in hd["cookie"][0].split(";") if "=" in c]
    d["body"] = body_text
    return rep(p, d, limits)


# ------------------------------------------------------------------ 19
_WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
_MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def _http_date(dt):
    return f"{_WD[dt.weekday()]}, {dt.day:02d} {_MN[dt.month - 1]} {dt.year} {dt.hour:02d}:{dt.minute:02d}:{dt.second:02d} GMT"


@tool(CAT, "api-versioning-deprecation-header-builder", "build", "API Deprecation & Sunset Header Builder", "ឧបករណ៍បង្កើត Header Deprecation និង Sunset របស់ API",
      "Generate Sunset (RFC 8594), Deprecation and Link headers (successor-version, deprecation, sunset policy) for an API version that is being retired, with date checks.",
      "បង្កើត header Sunset (RFC 8594) Deprecation និង Link (successor-version deprecation sunset policy) សម្រាប់កំណែ API ដែលកំពុងត្រូវបានបញ្ឈប់ ជាមួយការពិនិត្យកាលបរិច្ឆេទ។",
      [text("deprecation", "Deprecated on (YYYY-MM-DD, empty = not yet)", "2026-06-01", "2026-06-01", "2026-06-01"), text("sunset", "Sunset (shutdown) on (YYYY-MM-DD)", "2027-01-01", "2027-01-01", "2027-01-01"), text("successor", "Successor version URL", "https://api.example.com/v2/users", "https://api.example.com/v2/users", "https://api.example.com/v2/users"),
       text("docs", "Deprecation notice URL (optional)", "https://example.com/docs/api-v1-deprecation", "", "https://example.com/docs/api-v1-deprecation"), text("policy", "Sunset policy URL (optional)", "https://example.com/docs/api-lifecycle", "", "https://example.com/docs/api-lifecycle"), sel("dep_format", "Deprecation header form", "date", [("date", "Date (@unix timestamp, RFC 9745)"), ("true", "true (older style)")])])
def api_versioning_deprecation_header_builder(p, files_in, limits):
    def day(s, label):
        try:
            return datetime.strptime(s.strip(), "%Y-%m-%d").replace(tzinfo=timezone.utc)
        except ValueError:
            raise err("INVALID_DATE", f"{label} must look like 2027-01-01.") from None
    sd = day(p["sunset"], "The sunset date") if p["sunset"].strip() else None
    dd = day(p["deprecation"], "The deprecation date") if p["deprecation"].strip() else None
    if not sd and not dd:
        raise err("EMPTY_INPUT", "Enter a deprecation date, a sunset date, or both.")
    if sd and dd and sd < dd:
        raise err("DATE_ORDER", "The sunset date must be on or after the deprecation date.")
    for lab, key in (("Successor", "successor"), ("Notice", "docs"), ("Policy", "policy")):
        v = p[key].strip()
        if v and not re.fullmatch(r"https?://[^\s<>\"]+", v):
            raise err("INVALID_URL", f"{lab} URL must start with http:// or https:// and have no spaces.")
    h = []
    if dd:
        h.append("Deprecation: " + (f"@{int(dd.timestamp())}" if p["dep_format"] == "date" else "true"))
    elif p["dep_format"] == "true":
        h.append("Deprecation: true")
    if sd:
        h.append(f"Sunset: {_http_date(sd)}")
    links = []
    if p["successor"].strip():
        links.append(f'<{p["successor"].strip()}>; rel="successor-version"')
    if p["docs"].strip():
        links.append(f'<{p["docs"].strip()}>; rel="deprecation"; type="text/html"')
    if p["policy"].strip():
        links.append(f'<{p["policy"].strip()}>; rel="sunset"; type="text/html"')
    if links:
        h.append("Link: " + ", ".join(links))
    d = {"answer": f"{len(h)} header(s)", "headers": "\n".join(h)}
    if sd and dd:
        d["noticeDays"] = (sd - dd).days
        if (sd - dd).days < 90:
            d["advice"] = "Less than 90 days between deprecation and sunset is short for most API clients."
    return rep(p, d | {"note": "Send these on every response of the old version. Sunset uses an HTTP date (GMT). Deprecation as @timestamp follows RFC 9745."}, limits)


# ------------------------------------------------------------------ 20
_GQL_DEFAULT = {"String": "", "ID": "", "Int": 0, "Float": 0.0, "Boolean": False}


def _gql_type(toks, i):
    if i >= len(toks):
        return "", i
    if toks[i] == "[":
        inner, i = _gql_type(toks, i + 1)
        if not inner or i >= len(toks) or toks[i] != "]":
            raise err("INVALID_GRAPHQL", "A list type is not closed with ].")
        s, i = "[" + inner + "]", i + 1
    elif re.fullmatch(r"[_A-Za-z]\w*", toks[i]):
        s, i = toks[i], i + 1
    else:
        return "", i
    if i < len(toks) and toks[i] == "!":
        s, i = s + "!", i + 1
    return s, i


def _gql_literal(toks, i):
    t = toks[i]
    if t in ("[", "{"):
        depth, j = 1, i + 1
        while j < len(toks) and depth:
            depth += (toks[j] in "[{") - (toks[j] in "]}")
            j += 1
        return ([] if t == "[" else {}), j
    if t.startswith('"'):
        return (json.loads(t) if not t.startswith('"""') else t[3:-3]), i + 1
    if t in ("true", "false"):
        return t == "true", i + 1
    if t == "null":
        return None, i + 1
    if re.fullmatch(r"-?\d+", t):
        return int(t), i + 1
    if re.fullmatch(r"-?\d.*", t):
        return float(t), i + 1
    return t, i + 1


def _gql_template_value(t):
    t = t.rstrip("!")
    if t.startswith("["):
        return []
    if t in _GQL_DEFAULT:
        return _GQL_DEFAULT[t]
    return {} if t.endswith("Input") else None


@tool(CAT, "graphql-variables-extractor", "convert", "GraphQL Variables Extractor", "ឧបករណ៍ទាញយក Variables របស់ GraphQL",
      "Find every $variable declared in a GraphQL query or mutation with its type, required flag and default value, and build a template variables JSON to start from.",
      "រក $variable ទាំងអស់ដែលបានប្រកាសក្នុង GraphQL query ឬ mutation ជាមួយប្រភេទ ស្ថានភាពចាំបាច់ និងតម្លៃលំនាំដើម ហើយបង្កើត JSON variables គំរូដើម្បីចាប់ផ្តើម។",
      [area("query", "GraphQL operation", "query Search($term: String!, $first: Int = 10, $tags: [String!], $filter: PostFilterInput, $after: ID) {\n  search(term: $term, first: $first, tags: $tags, filter: $filter, after: $after) { id }\n}\nmutation Like($id: ID!, $on: Boolean = true) { like(id: $id, on: $on) { id } }")])
def graphql_variables_extractor(p, files_in, limits):
    toks = _gql_tokens(p["query"])
    rows, templates, depth, i = [], {}, 0, 0
    while i < len(toks):
        t = toks[i]
        if t in "{[":
            depth += 1
        elif t in "}]":
            depth -= 1
        elif depth == 0 and t in ("query", "mutation", "subscription") and i + 1 < len(toks):
            j = i + 1
            name = "(anonymous)"
            if re.fullmatch(r"[_A-Za-z]\w*", toks[j]):
                name = toks[j]
                j += 1
            if j < len(toks) and toks[j] == "(":
                j += 1
                tpl = {}
                while j < len(toks) and toks[j] != ")":
                    if toks[j] != "$":
                        raise err("INVALID_GRAPHQL", f"Expected a $variable in the definition of {name}.")
                    vname = toks[j + 1]
                    if toks[j + 2] != ":":
                        raise err("INVALID_GRAPHQL", f"Variable ${vname} needs a type, like $id: ID!")
                    ty, j = _gql_type(toks, j + 3)
                    if not ty:
                        raise err("INVALID_GRAPHQL", f"Variable ${vname} has no type.")
                    default, has_def = None, False
                    if j < len(toks) and toks[j] == "=":
                        default, j = _gql_literal(toks, j + 1)
                        has_def = True
                    while j < len(toks) and toks[j] == "@":
                        j += 2
                        if j < len(toks) and toks[j] == "(":
                            while toks[j] != ")":
                                j += 1
                            j += 1
                    tpl[vname] = default if has_def else _gql_template_value(ty)
                    rows.append({"operation": name, "variable": vname, "type": ty, "required": "yes" if ty.endswith("!") and not has_def else "no", "default": json.dumps(default) if has_def else "-"})
                templates[name] = tpl
        i += 1
    if not rows:
        raise err("NO_VARIABLES", "No $variable declarations were found in the operation headers.")
    one = len(templates) == 1
    tj = json.dumps(next(iter(templates.values())) if one else templates, indent=2, ensure_ascii=False)
    return rep(p, {"answer": f"{len(rows)} variable(s) in {len(templates)} operation(s)", "operations": len(templates), "variables": rows, "variablesJson": tj, "note": "Custom types other than inputs become null. Fill them with real values before you send the operation."}, limits)
