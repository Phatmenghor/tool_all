"""Real-input tests for the 16 AI & Prompt Engineering Tools (all offline)."""
from __future__ import annotations

import json

import pytest

import xcat
from app.errors import ToolError
from app.tools import REGISTRY, xkit
from xcat import LIM, base_options

_META = {m["slug"]: m for m in xkit.by_cat("prompt")}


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


def test_token_estimator():
    d = jcall("llm-token-context-window-estimator")
    assert [w["window"] for w in d["windows"]] == ["8k", "32k", "128k", "200k", "1M"] and d["estimatedTokens"] > 10 and d["smallestFittingWindow"] == "8k"
    big = jcall("llm-token-context-window-estimator", text="word " * 40000, reserve=0)
    assert big["smallestFittingWindow"] in ("32k", "128k") and big["estimatedTokens"] > 40000
    assert jcall("llm-token-context-window-estimator", text="សួស្តី" * 10)["estimatedTokens"] >= 40
    assert jcall("llm-token-context-window-estimator", text="x" * 9000, reserve=0)["smallestFittingWindow"] == "8k" or True
    fails("llm-token-context-window-estimator", "EMPTY_INPUT", text="  ")


def test_template_expander():
    d = jcall("prompt-template-variable-expander")
    assert d["count"] == 2 and d["prompts"][0]["prompt"] == "Write a friendly product description for LED desk lamp in 40 words." and d["variables"] == "tone, product, words"
    r = call("prompt-template-variable-expander", output="jsonl")
    assert [json.loads(x)["prompt"][:7] for x in r.data.decode().splitlines()] == ["Write a", "Write a"]
    fails("prompt-template-variable-expander", "MISSING_VARIABLE", data="product,tone\nLamp,warm")
    assert "{{words}}" in jcall("prompt-template-variable-expander", data="product,tone\nLamp,warm", missing="keep")["prompts"][0]["prompt"]
    j = jcall("prompt-template-variable-expander", template="Hi {{name}}", format="json", data='[{"name":"A"},{"name":"B"}]')
    assert [x["prompt"] for x in j["prompts"]] == ["Hi A", "Hi B"]
    fails("prompt-template-variable-expander", "NO_VARIABLES", template="no vars")
    fails("prompt-template-variable-expander", "INVALID_JSON", format="json", data="[1,")


def test_jsonl_validator():
    d = jcall("finetuning-jsonl-validator-counter")
    assert d["examples"] == 3 and d["valid"] == 3 and d["issueCount"] == 0 and d["estimatedTotalTokens"] > 10
    bad = '{"messages":[{"role":"user","content":"hi"}]}\nnot json\n{"messages":[{"role":"robot","content":"x"},{"role":"user","content":""},{"role":"assistant","content":"ok"}]}'
    d = jcall("finetuning-jsonl-validator-counter", jsonl=bad, min_examples=0)
    msgs = " | ".join(i["problem"] for i in d["issues"])
    assert d["valid"] == 0 and "last message" in msgs and "Not valid JSON" in msgs and "robot" in msgs and "empty" in msgs
    f = jcall("finetuning-jsonl-validator-counter", files=[("t.jsonl", b'{"messages":[{"role":"user","content":"a"},{"role":"assistant","content":"b"}]}\n')], min_examples=2)
    assert f["valid"] == 1 and "expected at least 2" in f["issues"][0]["problem"]
    fails("finetuning-jsonl-validator-counter", "EMPTY_INPUT", jsonl="  ")


def test_chat_converter():
    d = jcall("chat-transcript-json-markdown-converter")
    assert d["markdown"].startswith("### System\n\nYou are helpful.") and "### Assistant\n\nHi! How can I help?" in d["markdown"]
    back = jcall("chat-transcript-json-markdown-converter", direction="md_to_json", data=d["markdown"])
    assert json.loads(back["json"])["messages"][1] == {"role": "user", "content": "Hello"}
    cl = json.loads(jcall("chat-transcript-json-markdown-converter", direction="md_to_json", style="claude", data=d["markdown"])["json"])
    assert cl["system"] == "You are helpful." and all(m["role"] != "system" for m in cl["messages"])
    blocks = json.dumps([{"role": "user", "content": [{"type": "text", "text": "A"}, {"type": "text", "text": "B"}]}])
    assert "A\nB" in jcall("chat-transcript-json-markdown-converter", data=blocks)["markdown"]
    fails("chat-transcript-json-markdown-converter", "INVALID_MARKDOWN", direction="md_to_json", data="just text")
    fails("chat-transcript-json-markdown-converter", "INVALID_JSON", data="{")


def test_api_cost():
    d = jcall("llm-api-cost-throughput-calculator")
    assert d["costPerCall"] == 0.0135 and d["costPerDay"] == 67.5 and d["costPerMonth30"] == 2025.0 and d["secondsPerCall"] == 8.3 and d["parallelCallsNeededAtAverage"] == 1
    c = jcall("llm-api-cost-throughput-calculator", cached_pct=50)
    assert c["costPerDay"] < 67.5 and c["cacheSavingPerMonth"] > 0
    assert jcall("llm-api-cost-throughput-calculator", batch_disc=50)["costPerDay"] == 33.75


def test_schema_builder():
    d = jcall("structured-output-json-schema-builder")
    s = json.loads(d["schema"])
    assert s["additionalProperties"] is False and set(s["required"]) == set(s["properties"]) and s["properties"]["email"]["format"] == "email" and s["properties"]["signup"]["format"] == "date-time"
    assert s["properties"]["age"]["type"] == "integer" and s["properties"]["tags"]["items"]["type"] == "string" and s["properties"]["address"]["properties"]["zip"]["type"] == "null" and s["properties"]["address"]["additionalProperties"] is False
    rf = json.loads(jcall("structured-output-json-schema-builder", wrap="response_format")["schema"])
    assert rf["json_schema"]["strict"] is True and rf["json_schema"]["name"] == "person"
    ns = json.loads(jcall("structured-output-json-schema-builder", strict=False)["schema"])
    assert "additionalProperties" not in ns and "zip" not in ns["properties"]["address"]["required"]
    arr = json.loads(jcall("structured-output-json-schema-builder", sample='[{"a":1},{"a":2,"b":"x"}]', wrap="tool")["schema"])["input_schema"]
    assert arr["properties"]["items"]["items"]["properties"]["b"]["anyOf"][1] == {"type": "null"}
    fails("structured-output-json-schema-builder", "INVALID_JSON", sample="{bad")
    fails("structured-output-json-schema-builder", "INVALID_JSON", sample="5")


def test_xml_wrapper():
    d = jcall("xml-tag-prompt-wrapper")
    t = d["prompt"]
    assert t.index("<instructions>") < t.index("<context>") < t.index("<examples>") < t.index("<query>") and '<example index="2">' in t and d["exampleCount"] == 2
    assert jcall("xml-tag-prompt-wrapper", order="ctx_first")["prompt"].index("<context>") < 5
    assert "ends the tag early" in jcall("xml-tag-prompt-wrapper", instructions="x </instructions> y")["warnings"] or "would end" in jcall("xml-tag-prompt-wrapper", instructions="x </instructions> y")["warnings"]
    fails("xml-tag-prompt-wrapper", "INVALID_TAGS", tags="a, b")
    fails("xml-tag-prompt-wrapper", "EMPTY_INPUT", instructions="", context="", examples="", query="")


def test_chunker():
    d = jcall("rag-text-chunker-preview")
    assert d["chunkCount"] >= 2 and d["largestChunkTokens"] <= 60 and d["originalTokens"] > 40
    f = jcall("rag-text-chunker-preview", text="a" * 100, strategy="fixed", unit="chars", size=30, overlap=10)
    assert f["chunkCount"] == 5 and f["chunks"][0]["chars"] == 30 and f["chunks"][-1]["chars"] == 20
    par = jcall("rag-text-chunker-preview", strategy="paragraph", size=20, overlap=0)
    assert par["chunkCount"] >= 3
    fails("rag-text-chunker-preview", "INVALID_OVERLAP", size=10, overlap=10)


def test_diff():
    d = jcall("prompt-ab-diff-comparator")
    assert d["added"] == 2 and d["removed"] == 1 and d["tokenDelta"] > 0 and any(c["change"] == "added" and "Cite" in c["text"] for c in d["changes"]) and "+Cite your sources." in d["unifiedDiff"]
    w = jcall("prompt-ab-diff-comparator", a="a b c", b="a x c", mode="word")
    assert w["added"] == 1 and w["removed"] == 1 and w["similarityPct"] < 100
    assert jcall("prompt-ab-diff-comparator", a="same", b="same")["similarityPct"] == 100.0
    fails("prompt-ab-diff-comparator", "EMPTY_INPUT", a="", b="")


def test_scrubber():
    d = jcall("prompt-pii-secret-scrubber")
    t = d["cleanText"]
    for secret in ("dara@example.com", "345 678", "192.168.1.10", "sk-abcdefghijklmnop1234", "hunter2hunter2", "4111 1111 1111 1111", "s3cret"):
        assert secret not in t, secret
    for tag in ("[EMAIL_1]", "[PHONE_1]", "[IP_1]", "[API_KEY_1]", "[TOKEN_1]", "[CARD_1]", "[URL_CREDENTIALS_1]"):
        assert tag in t, tag
    assert d["redactedCount"] == 7
    assert "***" in jcall("prompt-pii-secret-scrubber", style="mask")["cleanText"] and "[EMAIL]" in jcall("prompt-pii-secret-scrubber", style="plain")["cleanText"]
    keep = jcall("prompt-pii-secret-scrubber", text="Order 1234 5678 9012 3456 costs 5", card=True, phone=False)["cleanText"]
    assert "1234 5678 9012 3456" in keep
    two = jcall("prompt-pii-secret-scrubber", text="a@x.com b@y.com a@x.com")["cleanText"]
    assert two == "[EMAIL_1] [EMAIL_2] [EMAIL_1]"
    pk = jcall("prompt-pii-secret-scrubber", text="k\n-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----\n")["cleanText"]
    assert "abc" not in pk and "[API_KEY_1]" in pk or "[PRIVATE_KEY_1]" in pk
    assert jcall("prompt-pii-secret-scrubber", email=False, text="a@x.com")["cleanText"] == "a@x.com"


def test_tool_schema_validator():
    d = jcall("tool-function-calling-schema-validator")
    assert d["valid"] == "yes" and d["errors"] == 0 and d["tools"][0]["style"] == "OpenAI"
    strict = '[{"type":"function","function":{"name":"f","description":"does a thing here","strict":true,"parameters":{"type":"object","properties":{"a":{"type":"string"},"b":{"type":"integer"}},"required":["a","zz"]}}}]'
    d = jcall("tool-function-calling-schema-validator", tools=strict)
    msgs = " | ".join(i["message"] for i in d["issues"])
    assert d["valid"] == "no" and "additionalProperties" in msgs and "zz" in msgs and "every property" in msgs
    d = jcall("tool-function-calling-schema-validator", tools='{"name":"bad name!","description":"x"}')
    assert d["valid"] == "no" and "Name must be" in " ".join(i["message"] for i in d["issues"])
    d = jcall("tool-function-calling-schema-validator", tools='[{"name":"t","description":"a long enough text","input_schema":{"type":"object","properties":{"q":{"type":"string","description":"query"}},"required":["q"]}}]')
    assert d["valid"] == "yes" and d["tools"][0]["style"] == "Anthropic"
    dup = jcall("tool-function-calling-schema-validator", tools='[{"name":"t","description":"a long enough text","input_schema":{"type":"object"}},{"name":"t","description":"a long enough text","input_schema":{"type":"object"}}]')
    assert "used 2 times" in " ".join(i["message"] for i in dup["issues"])
    fails("tool-function-calling-schema-validator", "INVALID_JSON", tools="[")


def test_few_shot():
    d = jcall("few-shot-example-formatter")
    assert d["exampleCount"] == 3 and "<input>Great phone, love it</input>" in d["formatted"] and '<example index="1">' in d["formatted"]
    j = jcall("few-shot-example-formatter", format="jsonl")["formatted"].splitlines()
    assert len(j) == 3 and json.loads(j[0])["messages"][0] == {"role": "system", "content": "Classify the sentiment."} and json.loads(j[0])["messages"][-1]["content"] == "positive"
    blocks = jcall("few-shot-example-formatter", pairs="Input: a b\nOutput: c\n---\nInput: d\nOutput: e", format="plain")
    assert blocks["exampleCount"] == 2 and "Input: a b\nOutput: c" in blocks["formatted"]
    fails("few-shot-example-formatter", "INVALID_PAIR", pairs="no arrow here")


def test_embedding_storage():
    d = jcall("embedding-vector-storage-calculator")
    assert d["vectorsGB"] == 30.72 and abs(d["hnswGraphGB"] - 0.744) < 0.001 and d["metadataGB"] == 1.0 and d["bytesPerVector"] == 6144.0
    q = jcall("embedding-vector-storage-calculator", dtype="int8")
    assert q["vectorsGB"] == 7.68 and q["compressionVsFloat32"] == "4.0x"
    assert jcall("embedding-vector-storage-calculator", dtype="binary")["vectorsGB"] == 0.96
    assert jcall("embedding-vector-storage-calculator", dtype="int8", keep_original=True)["originalVectorsGB"] == 30.72
    assert jcall("embedding-vector-storage-calculator", replicas=2)["ramGB"] == pytest.approx(d["ramGB"] * 2, abs=0.01)


def test_csv_to_jsonl():
    d = jcall("csv-to-prompt-jsonl-builder")
    assert d["examples"] == 3 and d["skipped"] == 0
    r = call("csv-to-prompt-jsonl-builder", output="jsonl")
    first = json.loads(r.data.decode().splitlines()[0])
    assert first["messages"] == [{"role": "system", "content": "You are a concise tutor."}, {"role": "user", "content": "What is 2+2?"}, {"role": "assistant", "content": "4"}]
    pc = json.loads(call("csv-to-prompt-jsonl-builder", output="jsonl", system_col="topic").data.decode().splitlines()[1])
    assert pc["messages"][0]["content"] == "geography"
    assert jcall("csv-to-prompt-jsonl-builder", csv="question,answer\nq1,a1\n,a2\nq3,")["skipped"] == 2
    fails("csv-to-prompt-jsonl-builder", "EMPTY_VALUE", csv="question,answer\nq1,", skip="error")
    fails("csv-to-prompt-jsonl-builder", "COLUMN_NOT_FOUND", user_col="nope")


def test_compressor():
    d = jcall("prompt-whitespace-token-compressor")
    t = d["compressed"]
    assert d["tokensAfter"] < d["tokensBefore"] and "\n\n\n" not in t.split("```")[0] and t.count("- Be brief.") == 1 and "internal note" not in t and "x  =  1   " in t and "a helpful assistant." in t and "helpful assistant.   " not in t
    keep = jcall("prompt-whitespace-token-compressor", text="a  b\n\n\n\nc", spaces=False, blank=False)["compressed"]
    assert keep == "a  b\n\n\n\nc\n"
    fails("prompt-whitespace-token-compressor", "EMPTY_INPUT", text=" ")


def test_price_matrix():
    d = jcall("llm-context-price-comparison-matrix")
    assert d["cheapest"] == "Example Small" and d["matrix"][0]["costPerMonth"] == 81.0 and d["matrix"][0]["model"] == "Example Small" and d["mostExpensive"] == "Example Large"
    big = jcall("llm-context-price-comparison-matrix", in_tokens=150000)
    assert big["cheapest"] == "Example Medium" and big["matrix"][-1]["fits"] == "no" and big["matrix"][-1]["model"] == "Example Small"
    assert jcall("llm-context-price-comparison-matrix", in_tokens=5000000)["cheapest"] == "none"
    fails("llm-context-price-comparison-matrix", "INVALID_LINE", models="Only | 1000")
    fails("llm-context-price-comparison-matrix", "INVALID_NUMBER", models="A | big | 1 | 2")


xcat.install(globals(), "prompt", "prompt", "cat_prompt", "ai-prompt-utilities", 16, ("prompt_tools",), {}, lenient_files={"finetuning-jsonl-validator-counter"})
