"""Real-input tests for the 20 API & Integration Tools."""
from __future__ import annotations

import json

import pytest

import xcat
from app.errors import ToolError
from app.tools import REGISTRY, xkit
from xcat import LIM, base_options

_META = {m["slug"]: m for m in xkit.by_cat("api")}


def call(slug, files=(), **opts):
    return REGISTRY[slug].fn(list(files), None, {**base_options(_META[slug]), **opts}, LIM)


def jcall(slug, files=(), **opts):
    r = call(slug, files, **opts)
    assert r.mime == "application/json", r.mime
    return json.loads(r.data)


def fails(slug, code, files=(), **opts):
    with pytest.raises(ToolError) as e:
        call(slug, files, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)

def test_openapi():
    d = jcall("openapi-swagger-validator-lister")
    assert d["operations"] == 3 and d["paths"] == 2 and d["errors"] == 0 and d["specVersion"] == "3.0.3"
    assert {(e["method"], e["path"]) for e in d["endpoints"]} == {("GET", "/users/{id}"), ("POST", "/orders"), ("GET", "/orders")}
    bad = "openapi: 3.0.0\ninfo: {title: X}\npaths:\n  /a/{id}:\n    get: {operationId: dup}\n    post: {operationId: dup, responses: {}}\n"
    d = jcall("openapi-swagger-validator-lister", spec=bad)
    msgs = " | ".join(i["message"] for i in d["issues"])
    assert "info.version" in msgs and "responses" in msgs and "'{id}'" in msgs and "unique" in msgs, msgs
    sw = json.dumps({"swagger": "2.0", "info": {"title": "t", "version": "1"}, "paths": {"/x": {"get": {"responses": {"200": {"description": "ok"}}}}}})
    assert jcall("openapi-swagger-validator-lister", spec=sw)["errors"] == 0
    fails("openapi-swagger-validator-lister", "INVALID_DOCUMENT", spec="{bad json")


def test_postman():
    d = jcall("postman-collection-converter")
    assert d["converted"] == 2 and "# Users / Create user" in d["code"] and "-H 'Authorization: Bearer TOKEN'" in d["code"]
    f = jcall("postman-collection-converter", lang="fetch")["code"]
    assert 'method: "POST"' in f and "// Users / Create user" in f
    assert "requests.post(" in jcall("postman-collection-converter", lang="python")["code"]
    fails("postman-collection-converter", "NOT_POSTMAN", collection="{\"a\": 1}")
    fails("postman-collection-converter", "INVALID_JSON", collection="{")


def test_curl_converter():
    c = lambda lang: jcall("curl-to-multi-language-converter", lang=lang)["code"]
    py = c("python")
    assert "requests.post(" in py and '"active": True' in py and "json={" in py
    assert 'http.NewRequest("POST", "https://api.example.com/users"' in c("go") and 'req.Header.Set("Authorization", "Bearer TOKEN")' in c("go")
    assert "CURLOPT_CUSTOMREQUEST => 'POST'" in c("php")
    assert 'HttpRequest.BodyPublishers.ofString("{\\"name\\"' in c("java")
    assert 'method: "post"' in c("axios") and "import axios" in c("axios")
    d = jcall("curl-to-multi-language-converter", curl="curl -u dara:pw https://x.io/a -H 'Accept: text/plain'", lang="python")
    assert d["method"] == "GET" and 'auth=("dara", "pw")' in d["code"]
    assert jcall("curl-to-multi-language-converter", curl="curl --json '{\"a\":1}' https://x.io", lang="fetch")["method"] == "POST"
    fails("curl-to-multi-language-converter", "INVALID_CURL", curl="wget https://x.io")
    fails("curl-to-multi-language-converter", "INVALID_CURL", curl="curl 'https://x.io")
    fails("curl-to-multi-language-converter", "MULTIPART_NOT_SUPPORTED", curl="curl -F a=b https://x.io")


def test_webhook():
    d = jcall("webhook-hmac-signature-verifier")
    assert d["match"] == "yes" and d["computedSignature"] == "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17"
    assert jcall("webhook-hmac-signature-verifier", payload="Hello, World?")["match"] == "no"
    assert "secret" not in json.dumps(jcall("webhook-hmac-signature-verifier")).lower().replace("webhook secret", "")
    import hashlib, hmac, base64
    sec, body, ts = "whsec_test", '{"id": 1}', "1700000000"
    v1 = hmac.new(sec.encode(), f"{ts}.{body}".encode(), hashlib.sha256).hexdigest()
    d = jcall("webhook-hmac-signature-verifier", provider="stripe", secret=sec, payload=body, signature=f"t={ts},v0=zz,v1={v1}")
    assert d["match"] == "yes"
    d = jcall("webhook-hmac-signature-verifier", provider="stripe", secret=sec, payload=body, signature=f"t={ts},v1={v1}", tolerance=300)
    assert d.get("tooOld") == "yes"
    sh = base64.b64encode(hmac.new(b"k", b"abc", hashlib.sha256).digest()).decode()
    assert jcall("webhook-hmac-signature-verifier", provider="shopify", secret="k", payload="abc", signature=sh)["match"] == "yes"
    assert jcall("webhook-hmac-signature-verifier", provider="generic", secret="k", payload="abc", signature="")["answer"].startswith("Signature computed")
    fails("webhook-hmac-signature-verifier", "MISSING_TIMESTAMP", provider="stripe", signature="", timestamp="")


def test_graphql_format():
    d = jcall("graphql-query-formatter-minifier")
    assert [o["name"] for o in d["operations"]] == ["GetUser", "F"] and "\n  user(id: $id) {" in d["graphql"] and "...F" in d["graphql"] and "... on Admin {" in d["graphql"]
    assert "# name" not in d["graphql"]
    m = jcall("graphql-query-formatter-minifier", mode="minify")["graphql"]
    assert m.startswith("query GetUser($id:ID!$first:Int=10){user(id:$id){") and "\n" not in m
    again = jcall("graphql-query-formatter-minifier", query=d["graphql"], mode="minify")["graphql"]
    assert again == m
    fails("graphql-query-formatter-minifier", "INVALID_GRAPHQL", query="query { a ")
    fails("graphql-query-formatter-minifier", "INVALID_GRAPHQL", query="query { a } }")
    fails("graphql-query-formatter-minifier", "INVALID_GRAPHQL", query="query { a % }")


def test_sdl_to_ts():
    d = jcall("graphql-sdl-to-typescript-converter")
    t = d["typescript"]
    assert "export interface User extends Node {" in t and "  name: string | null;" in t and "  tags: string[];" in t and "  posts: Array<Post | null> | null;" in t
    assert "export enum Role {\n  ADMIN = \"ADMIN\"," in t and "export type Result = User | Post;" in t and "export type DateTime = string;" in t and "export interface NewUser {" in t
    t2 = jcall("graphql-sdl-to-typescript-converter", nullable="optional", scalar_type="unknown")["typescript"]
    assert "  name?: string;" in t2 and "export type DateTime = unknown;" in t2 and "created: DateTime;" in t2
    fails("graphql-sdl-to-typescript-converter", "NO_DEFINITIONS", sdl="nothing here")


def test_json_to_openapi():
    import yaml
    d = jcall("json-to-openapi-schema-generator")
    y = yaml.safe_load(d["schema"])["components"]["schemas"]["User"]
    pr = y["properties"]
    assert pr["id"] == {"type": "integer"} and pr["email"]["format"] == "email" and pr["createdAt"]["format"] == "date-time"
    assert pr["orders"]["items"]["properties"]["id"]["format"] == "uuid" and pr["orders"]["items"]["properties"]["total"] == {"type": "number"}
    assert "profile" in y["required"] and pr["profile"]["properties"]["bio"] == {"nullable": True}
    h = yaml.safe_load(jcall("json-to-openapi-schema-generator", hoist=True)["schema"])["components"]["schemas"]
    assert set(h) == {"User", "Profile", "OrdersItem"} and h["User"]["properties"]["profile"] == {"$ref": "#/components/schemas/Profile"}
    arr = jcall("json-to-openapi-schema-generator", json='[{"a": 1, "b": "x"}, {"a": 2.5}]', format="json")
    s = json.loads(arr["schema"])["components"]["schemas"]["User"]
    assert s["properties"]["a"] == {"type": "number"} and s["required"] == ["a"]
    fails("json-to-openapi-schema-generator", "INVALID_JSON", json="[1, 2]")
    fails("json-to-openapi-schema-generator", "INVALID_JSON", json="{")


def test_pagination():
    d = jcall("rest-api-pagination-envelope-builder")
    b = json.loads(d["body"])
    assert b["meta"]["totalPages"] == 5 and b["links"]["next"].endswith("page=3&pageSize=20") and d["sqlHint"] == "LIMIT 20 OFFSET 20" and "X-Total-Count: 95" in d["headers"]
    assert "prev" not in json.loads(jcall("rest-api-pagination-envelope-builder", page=1)["body"])["links"]
    fails("rest-api-pagination-envelope-builder", "PAGE_OUT_OF_RANGE", page=9)
    c = jcall("rest-api-pagination-envelope-builder", mode="cursor")
    cb = json.loads(c["body"])
    import base64
    assert json.loads(base64.urlsafe_b64decode(cb["page"]["nextCursor"] + "==")) == {"id": 60} and c["sqlHint"].startswith("WHERE id > 40")
    pr = jcall("rest-api-pagination-envelope-builder", mode="problem")
    pb = json.loads(pr["body"])
    assert pr["contentType"] == "application/problem+json" and pb["status"] == 422 and pb["errors"][0] == {"field": "email", "message": "must be a valid email"}
    fails("rest-api-pagination-envelope-builder", "INVALID_URL", mode="problem", type_uri="not a uri")
    fails("rest-api-pagination-envelope-builder", "INVALID_URL", base_url="ftp://x")


def test_pkce():
    d = jcall("oauth2-pkce-auth-url-builder")
    assert d["codeChallenge"] == "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
    assert "code_challenge_method=S256" in d["authorizeUrl"] and "redirect_uri=https%3A%2F%2Fapp.example.com%2Fcallback" in d["authorizeUrl"] and "scope=openid%20profile%20email" in d["authorizeUrl"]
    g = jcall("oauth2-pkce-auth-url-builder", generate=True, state="", nonce=True)
    import base64, hashlib, re
    assert re.fullmatch(r"[A-Za-z0-9\-._~]{43,128}", g["codeVerifier"]) and g["codeVerifier"] != d["codeVerifier"]
    assert g["codeChallenge"] == base64.urlsafe_b64encode(hashlib.sha256(g["codeVerifier"].encode()).digest()).decode().rstrip("=") and len(g["state"]) >= 16 and "nonce=" in g["authorizeUrl"]
    fails("oauth2-pkce-auth-url-builder", "INVALID_VERIFIER", verifier="short")
    fails("oauth2-pkce-auth-url-builder", "INVALID_URL", authorize_url="http://evil.example.com/auth")


def test_curl_builder():
    d = jcall("curl-command-builder")
    assert d["oneLine"] == "curl -X POST -H 'Accept: application/json' -H 'X-Request-Id: 123' -H 'Authorization: Bearer TOKEN' -H 'Content-Type: application/json' -d '{\"name\": \"Dara\", \"active\": true}' https://api.example.com/users"
    f = jcall("curl-command-builder", method="PUT", auth="basic", credential="u:p w", body_type="form", body="a=1\nb=hello world", headers="")
    assert "-u 'u:p w'" in f["command"] and "--data-urlencode 'b=hello world'" in f["command"]
    assert jcall("curl-command-builder", method="GET", auth="none", body_type="none", follow=True)["oneLine"].startswith("curl -L ")
    fails("curl-command-builder", "INVALID_URL", url="ftp://x")
    fails("curl-command-builder", "INVALID_JSON", body="{bad")
    fails("curl-command-builder", "INVALID_HEADER", headers="NoColon")


def test_backoff():
    d = jcall("api-rate-limit-backoff-calculator", jitter="none")
    assert [r["maxMs"] for r in d["schedule"]] == [500, 1000, 2000, 4000, 8000, 16000] and d["totalWorstSeconds"] == 31.5
    assert d["callsInWindow"] == 700.0 and d["secondsToRefillFull"] == 10.0 and d["sustainedPerMinute"] == 600.0
    c = jcall("api-rate-limit-backoff-calculator", jitter="none", cap_ms=3000)
    assert [r["maxMs"] for r in c["schedule"]][-3:] == [3000, 3000, 3000]
    a, b = jcall("api-rate-limit-backoff-calculator"), jcall("api-rate-limit-backoff-calculator")
    assert a["schedule"] == b["schedule"] and all(0 <= r["sampleMs"] <= r["maxMs"] for r in a["schedule"])
    e = jcall("api-rate-limit-backoff-calculator", jitter="equal")
    assert all(r["maxMs"] / 2 - 1 <= r["sampleMs"] <= r["maxMs"] for r in e["schedule"])


def test_cache_headers():
    d = jcall("http-cache-control-header-builder")
    assert d["headers"].splitlines()[0] == "Cache-Control: public, max-age=60, s-maxage=600, stale-while-revalidate=86400, stale-if-error=86400" and "Vary: Accept-Encoding" in d["headers"] and "Surrogate-Control: max-age=600" in d["headers"]
    assert jcall("http-cache-control-header-builder", preset="immutable")["answer"] == "Cache-Control: public, max-age=31536000, immutable"
    assert jcall("http-cache-control-header-builder", preset="no-store")["answer"] == "Cache-Control: no-store"
    assert jcall("http-cache-control-header-builder", preset="api-private")["answer"] == "Cache-Control: private, no-cache, max-age=0"
    w = jcall("http-cache-control-header-builder", preset="custom", vis="private", s_maxage=100, must=True, swr=10, no_cache=False)
    assert "no effect" in w["warnings"] and "must-revalidate forbids" in w["warnings"]
    assert 'ETag: W/"' in jcall("http-cache-control-header-builder", etag="weak")["headers"]
    fails("http-cache-control-header-builder", "INVALID_HEADER", vary="bad header!")


def test_json_rpc():
    d = jcall("json-rpc-request-response-validator")
    assert d["valid"] == "no" and [r["kind"] for r in d["summary"]] == ["request", "notification", "response", "request", "response"] and len(d["problems"]) == 4
    ok = '{"jsonrpc": "2.0", "method": "sum", "params": [1, 2], "id": "a"}'
    assert jcall("json-rpc-request-response-validator", payload=ok)["valid"] == "yes"
    both = '{"jsonrpc": "2.0", "result": 1, "error": {"code": -32600, "message": "x"}, "id": 1}'
    assert "not both" in jcall("json-rpc-request-response-validator", payload=both)["problems"][0]["problem"]
    assert "reserved" in jcall("json-rpc-request-response-validator", payload='{"jsonrpc":"2.0","method":"rpc.x","id":1}')["problems"][0]["problem"]
    fails("json-rpc-request-response-validator", "EMPTY_BATCH", payload="[]")
    fails("json-rpc-request-response-validator", "INVALID_JSON", payload="{")


def test_proto():
    d = jcall("grpc-proto-to-json-template")
    t = json.loads(d["jsonTemplate"])
    assert t["displayName"] == "" and t["tags"] == [""] and t["scores"] == {"key": 0} and t["home"] == {"street": "", "city": ""} and t["status"] == "UNKNOWN" and t["createdAt"].startswith("2026") and "email" in t and "phone" in t
    assert [r["number"] for r in d["fields"]] == list(range(1, 11)) and d["fields"][3]["label"] == "repeated"
    assert "display_name" in json.loads(jcall("grpc-proto-to-json-template", camel=False)["jsonTemplate"])
    assert jcall("grpc-proto-to-json-template", message="Address")["answer"] == "Message Address: 2 field(s)"
    fails("grpc-proto-to-json-template", "MESSAGE_NOT_FOUND", message="Nope")
    fails("grpc-proto-to-json-template", "NO_MESSAGES", proto="syntax = 'proto3';")


def test_latency():
    d = jcall("api-latency-percentile-sla-calculator", samples=" ".join(str(i) for i in range(1, 101)), target_ms=95.0, slo=90.0)
    pc = {r["percentile"]: r["ms"] for r in d["percentiles"]}
    assert pc["p50"] == 50 and pc["p90"] == 90 and pc["p95"] == 95 and pc["p99"] == 99 and d["meanMs"] == 50.5
    assert d["slowerThanTarget"] == 5 and d["withinTargetPercent"] == 95.0 and d["sloMet"] == "yes" and d["errorBudgetBurnPercent"] == 50.0
    lin = jcall("api-latency-percentile-sla-calculator", samples="10 20 30 40", method="linear")
    assert {r["percentile"]: r["ms"] for r in lin["percentiles"]}["p50"] == 25.0
    assert jcall("api-latency-percentile-sla-calculator", samples="1 2", failed=2, target_ms=10.0, slo=50.0)["withinTargetPercent"] == 50.0
    fails("api-latency-percentile-sla-calculator", "EMPTY_INPUT", samples="no numbers")
    fails("api-latency-percentile-sla-calculator", "INVALID_VALUE", samples="5 -3")


def test_forms():
    d = jcall("multipart-form-urlencoded-builder")
    assert d["body"] == "name=Dara+Sok&email=dara%40example.com&note=a%26b%3Dc" and d["skippedFileLines"] == 1
    assert jcall("multipart-form-urlencoded-builder", plus=False)["body"].startswith("name=Dara%20Sok")
    r = jcall("multipart-form-urlencoded-builder", mode="decode", data="a=1&b=hello%20world&a=2&c=")
    assert [(f["key"], f["value"]) for f in r["fields"]] == [("a", "1"), ("b", "hello world"), ("a", "2"), ("c", "")] and json.loads(r["json"])["a"] == ["1", "2"]
    m = jcall("multipart-form-urlencoded-builder", mode="multipart")
    assert m["parts"] == 4 and m["contentType"].startswith("multipart/form-data; boundary=") and 'filename="me.png"' in m["preview"] and m["preview"].rstrip().endswith("--")
    exp = "".join(f'--{"----ShadowToolsBoundary7MA4YWxkTrZu0gW"}' for _ in range(0))
    assert m["contentLength"] == len(m["preview"].replace("\n", "\r\n").encode())
    fails("multipart-form-urlencoded-builder", "INVALID_BOUNDARY", mode="multipart", boundary="bad boundary!")
    fails("multipart-form-urlencoded-builder", "INVALID_LINE", mode="multipart", data="nokeyvalue")
    fails("multipart-form-urlencoded-builder", "EMPTY_INPUT", mode="decode", data="  ")


def test_sse():
    d = jcall("sse-event-stream-parser")
    assert d["events"] == 3 and d["comments"] == 1 and d["lastEventId"] == "2" and d["retryMs"] == 5000
    ev = json.loads(d["json"])
    assert ev[0]["data"] == {"user": "dara", "text": "hi"} and ev[1]["data"] == "line one\nline two" and ev[2]["event"] == "done" and ev[2]["data"] == "[DONE]"
    assert jcall("sse-event-stream-parser", stream="data: 5\r\n\r\n")["events"] == 1
    assert json.loads(jcall("sse-event-stream-parser", stream="data:x\n\n")["json"])[0]["data"] == "x"
    fails("sse-event-stream-parser", "NO_EVENTS", stream=": only comments\n\n")


def test_raw_http():
    d = jcall("http-raw-request-response-parser")
    assert d["method"] == "POST" and d["path"] == "/api/users" and d["query"] == "id=7&x=1" and d["contentLengthMatches"] == "yes" and d["body"].strip() == '{"name": "Dara"}'
    assert {q["name"]: q["value"] for q in d["queryParams"]} == {"id": "7", "x": "1"}
    resp = "HTTP/1.1 200 OK\nTransfer-Encoding: chunked\nSet-Cookie: a=b\n\n5\nhello\n6\n world\n0\n\n"
    r = jcall("http-raw-request-response-parser", raw=resp)
    assert r["kind"] == "response" and r["status"] == 200 and r["reason"] == "OK" and r["body"] == "hello world" and r["chunkedDecoded"] == "yes"
    assert jcall("http-raw-request-response-parser", raw="GET / HTTP/1.1\r\nCookie: sid=SECRET; t=1\r\n\r\n")["cookies"][0]["value"] == "(hidden)"
    assert jcall("http-raw-request-response-parser", raw="GET / HTTP/1.1\nContent-Length: 9\n\nabc")["contentLengthMatches"] == "no"
    fails("http-raw-request-response-parser", "INVALID_START_LINE", raw="hello there")
    fails("http-raw-request-response-parser", "INVALID_HEADER", raw="GET / HTTP/1.1\nbroken header line\n\n")
    fails("http-raw-request-response-parser", "INVALID_CHUNK", raw="HTTP/1.1 200 OK\nTransfer-Encoding: chunked\n\nzz\nx\n")


def test_deprecation_headers():
    import calendar
    from datetime import datetime
    d = jcall("api-versioning-deprecation-header-builder")
    h = d["headers"].splitlines()
    assert h[0] == f"Deprecation: @{calendar.timegm(datetime(2026, 6, 1).timetuple())}" and h[1] == "Sunset: Fri, 01 Jan 2027 00:00:00 GMT" and 'rel="successor-version"' in h[2] and d["noticeDays"] == 214
    assert jcall("api-versioning-deprecation-header-builder", dep_format="true")["headers"].startswith("Deprecation: true")
    assert "Deprecation: true" in jcall("api-versioning-deprecation-header-builder", deprecation="", dep_format="true")["headers"]
    assert "short" in jcall("api-versioning-deprecation-header-builder", sunset="2026-07-01")["advice"]
    fails("api-versioning-deprecation-header-builder", "DATE_ORDER", sunset="2026-01-01")
    fails("api-versioning-deprecation-header-builder", "INVALID_DATE", sunset="soon")
    fails("api-versioning-deprecation-header-builder", "INVALID_URL", successor="javascript:alert(1)")
    fails("api-versioning-deprecation-header-builder", "EMPTY_INPUT", sunset="", deprecation="")


def test_gql_variables():
    d = jcall("graphql-variables-extractor")
    rows = {(r["operation"], r["variable"]): r for r in d["variables"]}
    assert rows[("Search", "term")]["required"] == "yes" and rows[("Search", "first")]["default"] == "10" and rows[("Search", "tags")]["type"] == "[String!]" and rows[("Like", "on")]["default"] == "true"
    t = json.loads(d["variablesJson"])
    assert t["Search"] == {"term": "", "first": 10, "tags": [], "filter": {}, "after": ""} and t["Like"] == {"id": "", "on": True}
    one = jcall("graphql-variables-extractor", query="query Q($id: ID!, $n: Int!) { a }")
    assert json.loads(one["variablesJson"]) == {"id": "", "n": 0}
    fails("graphql-variables-extractor", "NO_VARIABLES", query="query { a }")
    fails("graphql-variables-extractor", "INVALID_GRAPHQL", query="query Q($id) { a }")


xcat.install(globals(), "api", "api", "cat_api", "api-integration-tools", 20, ("api_tools",), {})
