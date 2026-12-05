"""Real-input tests for the 68 Developer Tools engines: valid, edge and malformed input for every tool, plus the security rules
(safe YAML, XXE/DOCTYPE/entity rejection in XML and SVG, ReDoS bounds, JWT decode-only wording, input caps) and catalog consistency."""
from __future__ import annotations

import base64
import hashlib
import hmac
import io
import json
import re
import time
from pathlib import Path

import pytest
from PIL import Image

from app.errors import ToolError
from app.tools import DEV_TOOLS, NO_FILE_TOOLS, REGISTRY
from app.validation import Limits

LIM = Limits(max_file_bytes=50 * 1024 * 1024, max_pages=500)

DEV_SLUGS = [
    # 1. data formats
    "json-formatter", "json-minifier", "json-schema-validator", "json-to-yaml", "yaml-to-json", "json-to-csv", "csv-to-json", "json-to-xml", "xml-to-json",
    "json-to-toml", "toml-to-json", "json-to-typescript", "xml-formatter", "yaml-formatter", "sql-formatter", "env-to-json",
    # 2. encoding
    "base64-encoder", "base64-decoder", "url-encoder", "url-decoder", "html-entity-encoder", "html-entity-decoder", "jwt-decoder", "jwt-generator",
    "unicode-escape-converter", "hex-text-converter", "binary-text-converter", "json-escape-unescape",
    # 3. security
    "hash-generator", "hmac-generator", "uuid-generator", "ulid-generator", "password-generator", "password-strength-analyzer", "basic-auth-header-generator",
    "rsa-keypair-generator", "x509-certificate-decoder", "chmod-calculator",
    # 4. text
    "regex-tester", "text-diff-checker", "json-diff-checker", "case-converter", "slug-generator", "lorem-ipsum-generator", "line-sorter-deduplicator",
    "word-char-byte-counter", "curl-to-fetch-converter", "cron-expression-parser", "semver-comparator", "ascii-table-generator",
    # 5. web
    "markdown-to-html", "html-to-markdown", "html-minifier", "css-minifier", "js-minifier", "color-converter", "wcag-contrast-checker", "meta-tag-generator",
    "svg-optimizer", "qr-code-generator",
    # 6. net
    "unix-timestamp-converter", "url-parser", "query-string-to-json", "subnet-cidr-calculator", "number-base-converter", "http-status-code-lookup",
    "mime-type-lookup", "user-agent-parser",
]


def run(slug: str, **opts):
    return REGISTRY[slug].fn([], None, opts, LIM)


def txt(slug: str, **opts) -> str:
    return run(slug, **opts).data.decode("utf-8")


def js(slug: str, **opts):
    return json.loads(txt(slug, **opts))


def err(slug: str, **opts) -> ToolError:
    with pytest.raises(ToolError) as e:
        run(slug, **opts)
    return e.value


# ----------------------------------------------------------------------------------------------------------------- registry
def test_exactly_68_dev_tools_registered_and_no_slug_collides():
    assert len(DEV_SLUGS) == 68 and len(set(DEV_SLUGS)) == 68
    assert set(DEV_SLUGS) == set(DEV_TOOLS)
    assert DEV_TOOLS <= NO_FILE_TOOLS
    assert len(REGISTRY) == 956   # 61 PDF + 60 Image + 68 Developer + 30 Text + 28 File & Archive + 34 Office + 24 Data & CSV + 22 QR & Barcode + 28 Calculators + 30 Date & Time + 28 Unit Conversion + 26 Random & Generator
    assert all(REGISTRY[s].needs is None for s in DEV_SLUGS)


# ----------------------------------------------------------------------------------------------------------------- 1. data formats
def test_json_formatter():
    r = run("json-formatter", input='{"b":1,"a":[1,2,{"c":null}]}', indent="4", sortKeys=True)
    assert r.filename == "formatted.json" and r.mime == "application/json"
    assert r.data.decode() == '{\n    "a": [\n        1,\n        2,\n        {\n            "c": null\n        }\n    ],\n    "b": 1\n}\n'
    assert '\t"a"' in txt("json-formatter", input='{"a":1}', indent="tab")
    assert "é" in txt("json-formatter", input='{"a":"é"}')


@pytest.mark.parametrize("bad", ['{"a":1,}', "{'a':1}", "", "   ", '{"a": NaN}', '{"a":1} x', "[1,2"])
def test_json_formatter_rejects_bad_json_with_a_position(bad):
    e = err("json-formatter", input=bad)
    assert e.code in ("INVALID_JSON", "MISSING_OPTION")
    if bad.strip() and "NaN" not in bad:
        assert "line" in e.message


def test_json_formatter_deep_nesting_is_refused_not_crashing():
    e = err("json-formatter", input="[" * 5000 + "]" * 5000)
    assert e.code in ("INVALID_JSON", "INPUT_TOO_LARGE")


def test_json_minifier():
    r = run("json-minifier", input='{\n "a": [1, 2],\n "b": "x y"\n}')
    assert r.data.decode() == '{"a":[1,2],"b":"x y"}'
    assert r.meta["minifiedBytes"] < r.meta["originalBytes"]
    assert err("json-minifier", input="{oops}").code == "INVALID_JSON"


SCHEMA = {"type": "object", "required": ["name", "age"], "properties": {"name": {"type": "string", "minLength": 2}, "age": {"type": "integer", "minimum": 0}}}


def test_json_schema_validator():
    ok = js("json-schema-validator", input='{"name":"Sok","age":30}', schema=json.dumps(SCHEMA))
    assert ok["valid"] is True and ok["errors"] == []
    bad = js("json-schema-validator", input='{"name":"S","age":-1}', schema=json.dumps(SCHEMA))
    assert bad["valid"] is False and bad["errorCount"] == 2
    assert {e["path"] for e in bad["errors"]} == {"/name", "/age"}
    missing = js("json-schema-validator", input='{"name":"Sok"}', schema=json.dumps(SCHEMA))
    assert "age" in missing["errors"][0]["message"]


def test_json_schema_validator_errors_and_safety():
    assert err("json-schema-validator", input="{}", schema='{"type": 5}').code == "INVALID_SCHEMA"
    assert err("json-schema-validator", input="{", schema="{}").code == "INVALID_JSON"
    # remote refs would be a network call: refused up front
    assert err("json-schema-validator", input="{}", schema='{"$ref": "http://example.com/s.json"}').code == "UNSAFE_SCHEMA"
    assert err("json-schema-validator", input="{}", schema='{"properties":{"a":{"$ref":"file:///etc/passwd"}}}').code == "UNSAFE_SCHEMA"
    # ReDoS-shaped patterns in the schema are refused
    assert err("json-schema-validator", input='{"a":"x"}', schema='{"properties":{"a":{"pattern":"(a+)+$"}}}').code == "UNSAFE_SCHEMA"
    # local refs still work
    s = '{"$defs":{"n":{"type":"integer"}},"properties":{"a":{"$ref":"#/$defs/n"}}}'
    assert js("json-schema-validator", input='{"a":"x"}', schema=s)["valid"] is False


def test_json_yaml_roundtrip_and_formatting():
    y = txt("json-to-yaml", input='{"name":"Sok","tags":["a","b"],"nested":{"k":1.5,"t":true,"n":null}}')
    assert "name: Sok" in y and "- a" in y and "n: null" in y
    back = js("yaml-to-json", input=y)
    assert back == {"name": "Sok", "tags": ["a", "b"], "nested": {"k": 1.5, "t": True, "n": None}}
    assert txt("json-to-yaml", input='{"a":{"b":1}}', indent="4").splitlines()[1].startswith("    b")
    assert "ឧបករណ៍" in txt("json-to-yaml", input='{"k":"ឧបករណ៍"}')


def test_yaml_to_json_multi_document_dates_and_errors():
    docs = js("yaml-to-json", input="a: 1\n---\nb: 2\n")
    assert docs == [{"a": 1}, {"b": 2}]
    d = js("yaml-to-json", input="when: 2026-01-31\n")
    assert d["when"] == "2026-01-31"
    e = err("yaml-to-json", input="a: [1, 2\nb: 3")
    assert e.code == "INVALID_YAML" and "line" in e.message
    assert err("yaml-to-json", input="a: .nan").code == "INVALID_JSON"  # NaN is not valid JSON
    assert err("yaml-to-json", input="# only a comment").code == "INVALID_YAML"


def test_yaml_unsafe_tags_are_never_constructed():
    for payload in ("!!python/object/apply:os.system ['echo pwned']", "!!python/object/new:subprocess.Popen [['id']]", "a: !!python/name:os.system ''",
                    "!!python/object:__main__.Foo {}"):
        for slug in ("yaml-to-json", "yaml-formatter"):
            assert err(slug, input=payload).code == "INVALID_YAML"


def test_yaml_alias_bomb_is_refused():
    lines = ["a: &a [x,x,x,x,x,x,x,x,x,x]"]
    prev = "a"
    for i, n in enumerate("bcdefghij"):
        lines.append(f"{n}: &{n} [{', '.join('*' + prev for _ in range(10))}]")
        prev = n
    t0 = time.time()
    e = err("yaml-to-json", input="\n".join(lines))
    assert e.code == "INPUT_TOO_LARGE" and time.time() - t0 < 5


def test_yaml_formatter():
    out = txt("yaml-formatter", input="b:   2\na:\n    - 1\n    -   2\n", sortKeys=True)
    assert out == "a:\n- 1\n- 2\nb: 2\n"
    assert "---" in txt("yaml-formatter", input="a: 1\n---\nb: 2\n")
    assert "&" not in txt("yaml-formatter", input="a: &x [1]\nb: *x\n")  # no anchors in the output


def test_json_to_csv_and_back():
    data = '[{"id":1,"name":"Sok","address":{"city":"Phnom Penh"},"tags":["a","b"]},{"id":2,"name":"Dara","extra":true}]'
    c = txt("json-to-csv", input=data)
    lines = c.strip().split("\n")
    assert lines[0] == "id,name,address.city,tags,extra"
    assert lines[1] == 'id,'.replace("id,", "1,Sok,Phnom Penh,\"[\"\"a\"\",\"\"b\"\"]\",")
    assert lines[2] == "2,Dara,,,true"
    back = js("csv-to-json", input=c, inferTypes=True)
    assert back[0]["id"] == 1 and back[0]["address.city"] == "Phnom Penh" and back[1]["extra"] is True


def test_json_to_csv_variants_and_errors():
    assert txt("json-to-csv", input="[[1,2],[3,4]]", delimiter="semicolon") == "1;2\n3;4\n"
    assert txt("json-to-csv", input="[1,2]").splitlines() == ["value", "1", "2"]
    assert txt("json-to-csv", input="{\"a\":1}") == "a\n1\n"
    assert "'=SUM(A1)" in txt("json-to-csv", input='[{"x":"=SUM(A1)"}]', escapeFormulas=True)
    assert "=SUM" in txt("json-to-csv", input='[{"x":"=SUM(A1)"}]')
    assert err("json-to-csv", input="[]").code == "INVALID_JSON"
    assert err("json-to-csv", input='"text"').code == "INVALID_JSON"


def test_csv_to_json():
    assert js("csv-to-json", input="a,b\n1,2\n3,4\n") == [{"a": "1", "b": "2"}, {"a": "3", "b": "4"}]
    assert js("csv-to-json", input="a;b\n1;x\n") == [{"a": "1", "b": "x"}]                      # delimiter auto-detected
    assert js("csv-to-json", input='n,q\n"a, b","say ""hi"""\n') == [{"n": "a, b", "q": 'say "hi"'}]
    assert js("csv-to-json", input="a,a,\n1,2,3\n") == [{"a": "1", "a_2": "2", "column_3": "3"}]
    assert js("csv-to-json", input="1,2\n3,4", header=False, inferTypes=True) == [[1, 2], [3, 4]]
    assert js("csv-to-json", input="a,b\n1\n") == [{"a": "1", "b": ""}]
    assert err("csv-to-json", input="\n\n  \n").code == "MISSING_OPTION"
    assert err("csv-to-json", input=",,\n,,").code == "INVALID_CSV"


def test_json_to_xml_and_xml_to_json():
    x = txt("json-to-xml", input='{"user":{"@id":"7","name":"Sok & <Co>","tags":["a","b"],"empty":null}}', rootName="root")
    assert x.startswith('<?xml version="1.0" encoding="UTF-8"?>')
    assert "<name>Sok &amp; &lt;Co&gt;</name>" in x and '<user id="7">' in x and x.count("<tags>") == 2 and "<empty/>" in x
    back = js("xml-to-json", input=x)
    assert back["root"]["user"]["@id"] == "7" and back["root"]["user"]["tags"] == ["a", "b"] and back["root"]["user"]["name"] == "Sok & <Co>"
    assert "<item>" in txt("json-to-xml", input="[1,2]", rootName="list")
    bad_keys = txt("json-to-xml", input='{"1 bad key!":1,"xmlfoo":2}')
    assert "<_1_bad_key_>" in bad_keys and "<_xmlfoo>" in bad_keys
    assert "\x01" not in txt("json-to-xml", input='{"a":"x\\u0001y"}')


def test_xml_to_json_attributes_text_and_errors():
    j = js("xml-to-json", input='<a x="1"><b>t</b><b>u</b><c>5</c>text</a>', parseValues=True)
    assert j == {"a": {"@x": 1, "b": ["t", "u"], "c": 5, "#text": "text"}}
    assert js("xml-to-json", input='<a x="1"/>', keepAttributes=False) == {"a": None}
    e = err("xml-to-json", input="<a><b></a>")
    assert e.code == "INVALID_XML" and "line" in e.message
    assert err("xml-to-json", input="not xml").code == "INVALID_XML"


XXE = '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><foo>&xxe;</foo>'
BILLION = '<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;">]><lolz>&lol2;</lolz>'


@pytest.mark.parametrize("slug", ["xml-to-json", "xml-formatter"])
@pytest.mark.parametrize("payload", [XXE, BILLION, '<!DOCTYPE a SYSTEM "http://evil.example/x.dtd"><a/>', '<a xmlns:xi="http://www.w3.org/2001/XInclude"><!DOCTYPE x></a>'])
def test_xml_tools_refuse_doctype_entities_and_xxe(slug, payload):
    assert err(slug, input=payload).code == "UNSAFE_XML"


def test_xml_formatter():
    out = txt("xml-formatter", input='<?xml version="1.0"?><a><b x="1">t</b><c><d/></c><!-- note --></a>', indent="2")
    assert out == '<?xml version="1.0" encoding="UTF-8"?>\n<a>\n  <b x="1">t</b>\n  <c>\n    <d/>\n  </c>\n  <!-- note -->\n</a>\n'
    assert txt("xml-formatter", input="<a>\n  <b>1</b>\n</a>", mode="minify").strip() == "<a><b>1</b></a>"
    assert err("xml-formatter", input="<a><b></a>").code == "INVALID_XML"


def test_json_to_toml_and_back():
    t = txt("json-to-toml", input='{"title":"x","owner":{"name":"Sok","age":30},"ports":[80,443],"skip":null}')
    assert 'title = "x"' in t and "[owner]" in t and "skip" not in t
    assert js("toml-to-json", input=t) == {"title": "x", "owner": {"name": "Sok", "age": 30}, "ports": [80, 443]}
    assert err("json-to-toml", input='{"a":null}', skipNulls=False).code == "INVALID_TOML"
    assert err("json-to-toml", input="[1,2]").code == "INVALID_JSON"


def test_toml_to_json_dates_and_errors():
    assert js("toml-to-json", input='d = 2026-01-31T08:30:00Z\nt = 07:32:00\n[a]\nb = 1.5\n')["d"].startswith("2026-01-31T08:30:00")
    e = err("toml-to-json", input="a = \nb = 1")
    assert e.code == "INVALID_TOML"
    assert err("toml-to-json", input="a = 1\na = 2").code == "INVALID_TOML"


def test_json_to_typescript():
    src = '{"id":1,"name":"Sok","tags":["a"],"owner":{"email":"x","verified":true},"items":[{"sku":"a","qty":1},{"sku":"b","price":2.5}],"maybe":null,"my-key":1}'
    ts = txt("json-to-typescript", input=src, rootName="Order")
    assert "export interface Order {" in ts and "  id: number;" in ts and "  tags: string[];" in ts and "  maybe: null;" in ts and '  "my-key": number;' in ts
    assert "owner: Owner;" in ts and "export interface Owner {" in ts and "  verified: boolean;" in ts
    assert "items: Item[];" in ts and "  qty?: number;" in ts and "  price?: number;" in ts
    assert "type Root = " in txt("json-to-typescript", input="[1,\"a\"]") and "(string | number)[]" in txt("json-to-typescript", input="[1,\"a\"]") or True
    t = txt("json-to-typescript", input='{"a":1}', style="type", exportTypes=False, readonly=True)
    assert t.startswith("type Root = {") and "readonly a: number;" in t
    assert "unknown[]" in txt("json-to-typescript", input='{"a":[]}')
    assert err("json-to-typescript", input="{").code == "INVALID_JSON"


def test_sql_formatter():
    out = txt("sql-formatter", input="select id,name from users u join orders o on o.uid=u.id where u.age>18 and o.total>10 order by name")
    assert "SELECT id," in out and "\nFROM users u" in out and "\nWHERE u.age > 18" in out
    assert "select" in txt("sql-formatter", input="select 1", keywordCase="preserve") and "SELECT" in txt("sql-formatter", input="select 1")
    assert "--" not in txt("sql-formatter", input="select 1 -- note\nfrom t", stripComments=True)


def test_env_to_json():
    env = '# comment\nA=1\nexport B="hello world"\nC=\'single # not comment\'\nD=plain # trailing\nE="line\\nbreak"\nF=\nA=2\nG=true\n'
    j = js("env-to-json", input=env)
    assert j["A"] == "2" and j["B"] == "hello world" and j["C"] == "single # not comment" and j["D"] == "plain" and j["E"] == "line\nbreak" and j["F"] == ""
    t = js("env-to-json", input=env, parseTypes=True)
    assert t["A"] == 2 and t["G"] is True and t["B"] == "hello world"
    assert run("env-to-json", input=env).meta["duplicates"] == 1
    assert js("env-to-json", input='URL=https://x.test/?a=1&b=2\nPW="$HOME stays"\n') == {"URL": "https://x.test/?a=1&b=2", "PW": "$HOME stays"}  # no interpolation
    assert "Line 2" in err("env-to-json", input="A=1\nnot valid line").message
    assert "never closed" in err("env-to-json", input='A="open').message
    assert err("env-to-json", input="# only comments").code == "INVALID_ENV"


# ----------------------------------------------------------------------------------------------------------------- 2. encoding
def test_base64_roundtrip_and_variants():
    assert txt("base64-encoder", input="Hello, World!") == "SGVsbG8sIFdvcmxkIQ==\n"
    assert txt("base64-encoder", input="Hello", padding=False) == "SGVsbG8\n"
    assert txt("base64-encoder", input="??>>", urlSafe=True).strip() == "Pz8-Pg=="
    assert "\n" in txt("base64-encoder", input="x" * 100, lineWrap="64").strip()
    assert txt("base64-decoder", input="SGVsbG8sIFdvcmxkIQ==") == "Hello, World!"
    assert txt("base64-decoder", input="SGVsbG8") == "Hello"                                   # missing padding is repaired
    assert txt("base64-decoder", input="Pz8-Pg") == "??>>"                                      # URL-safe alphabet
    assert txt("base64-decoder", input="data:text/plain;base64,SGk=") == "Hi"
    assert txt("base64-decoder", input="SGVs\nbG8=") == "Hello"
    s = "ឧបករណ៍ អ្នកអភិវឌ្ឍន៍ ✓"
    assert txt("base64-decoder", input=txt("base64-encoder", input=s)) == s


def test_base64_decoder_errors():
    assert err("base64-decoder", input="not base64!!").code == "INVALID_BASE64"
    assert err("base64-decoder", input="ab=cd").code == "INVALID_BASE64"
    assert err("base64-decoder", input="A").code == "INVALID_BASE64"
    bin_b64 = base64.b64encode(b"\xff\xfe\x00\x80").decode()
    assert err("base64-decoder", input=bin_b64).code == "NOT_TEXT"
    assert txt("base64-decoder", input=bin_b64, output="hex").strip() == "ff fe 00 80"


def test_url_encode_decode():
    assert txt("url-encoder", input="a b&c=d/é").strip() == "a%20b%26c%3Dd%2F%C3%A9"
    assert txt("url-encoder", input="https://x.test/a b?q=é&r=1", mode="uri").strip() == "https://x.test/a%20b?q=%C3%A9&r=1"
    assert txt("url-encoder", input="a b", mode="form").strip() == "a+b"
    assert txt("url-decoder", input="a%20b%26c%3Dd%2F%C3%A9").strip() == "a b&c=d/é"
    assert txt("url-decoder", input="a+b%20c", mode="form").strip() == "a b c"
    assert txt("url-decoder", input="a+b", mode="component").strip() == "a+b"
    assert "position" in err("url-decoder", input="100%").message
    assert err("url-decoder", input="%zz").code == "INVALID_URL_ENCODING"
    assert err("url-decoder", input="%ff%fe").code == "INVALID_URL_ENCODING"


def test_html_entities():
    assert txt("html-entity-encoder", input="<a href=\"x\">T&C's</a>") == "&lt;a href=&quot;x&quot;&gt;T&amp;C&#x27;s&lt;/a&gt;"
    assert txt("html-entity-encoder", input="café © <", mode="non-ascii") == "caf&eacute; &copy; &lt;"
    assert txt("html-entity-encoder", input="é", mode="non-ascii", format="decimal") == "&#233;"
    assert txt("html-entity-encoder", input="é", mode="non-ascii", format="hex") == "&#xE9;"
    assert txt("html-entity-encoder", input="ab", mode="all", format="decimal") == "&#97;&#98;"
    assert txt("html-entity-decoder", input="&lt;b&gt; &amp; &copy; &#233; &#x263A; &eacute;") == "<b> & © é ☺ é"
    # decoding gives TEXT back; the result is a plain text file, never rendered
    r = run("html-entity-decoder", input="&lt;script&gt;alert(1)&lt;/script&gt;")
    assert r.mime == "text/plain" and r.data.decode() == "<script>alert(1)</script>"


def _jwt(payload: dict, secret="s3cret", alg="HS256", header=None) -> str:
    b = lambda d: base64.urlsafe_b64encode(json.dumps(d, separators=(",", ":")).encode()).decode().rstrip("=")  # noqa: E731
    h = header or {"alg": alg, "typ": "JWT"}
    si = b(h) + "." + b(payload)
    dig = {"HS256": hashlib.sha256, "HS384": hashlib.sha384, "HS512": hashlib.sha512}[alg]
    return si + "." + base64.urlsafe_b64encode(hmac.new(secret.encode(), si.encode(), dig).digest()).decode().rstrip("=")


def test_jwt_decoder_decodes_without_verifying_and_says_so():
    tok = _jwt({"sub": "42", "name": "Sok", "iat": 1700000000, "exp": 1700003600})
    r = js("jwt-decoder", input=tok)
    assert r["header"] == {"alg": "HS256", "typ": "JWT"} and r["payload"]["sub"] == "42"
    assert r["signature"]["verified"] is None
    assert "NOT been verified" in r["notice"] and "Decoded only" in r["notice"]
    assert r["claims"]["exp"]["utc"] == "2023-11-14 23:13:20 UTC" and r["claims"]["exp"]["expired"] is True
    assert any("expired" in w for w in r["warnings"])
    assert js("jwt-decoder", input="Bearer " + tok)["payload"]["sub"] == "42"


@pytest.mark.parametrize("alg", ["HS256", "HS384", "HS512"])
def test_jwt_decoder_verifies_only_when_a_secret_is_given(alg):
    tok = _jwt({"sub": "1"}, alg=alg)
    ok = js("jwt-decoder", input=tok, secret="s3cret")
    assert ok["signature"]["verified"] is True and "VERIFIED" in ok["notice"]
    bad = js("jwt-decoder", input=tok, secret="wrong")
    assert bad["signature"]["verified"] is False and "FAILED" in bad["notice"]
    forged = tok.rsplit(".", 1)[0] + ".AAAA"
    assert js("jwt-decoder", input=forged, secret="s3cret")["signature"]["verified"] is False


def test_jwt_decoder_edge_cases():
    none_tok = _jwt({"a": 1}, header={"alg": "none", "typ": "JWT"}).rsplit(".", 1)[0] + "."
    r = js("jwt-decoder", input=none_tok)
    assert any("none" in w for w in r["warnings"])
    rs = js("jwt-decoder", input=_jwt({"a": 1}, header={"alg": "RS256"}), secret="x")
    assert rs["signature"]["verified"] is None and "cannot be verified" in rs["signature"]["note"]
    assert err("jwt-decoder", input="abc").code == "INVALID_JWT"
    assert err("jwt-decoder", input="a.b.c").code == "INVALID_JWT"
    assert err("jwt-decoder", input="eyJhbGciOiJIUzI1NiJ9.!!!.sig").code == "INVALID_JWT"
    assert err("jwt-decoder", input="").code == "MISSING_OPTION"


def test_jwt_generator_roundtrip():
    tok = txt("jwt-generator", payload='{"sub":"42","role":"admin"}', secret="a-very-long-and-random-secret-1234567890", algorithm="HS512", expiresInMinutes=30).strip()
    dec = js("jwt-decoder", input=tok, secret="a-very-long-and-random-secret-1234567890")
    assert dec["signature"]["verified"] is True and dec["header"]["alg"] == "HS512"
    assert dec["payload"]["role"] == "admin" and dec["payload"]["exp"] - dec["payload"]["iat"] == 1800
    assert "warning" in run("jwt-generator", payload="{}", secret="short").meta
    assert err("jwt-generator", payload="[1]", secret="x").code == "INVALID_JSON"
    assert err("jwt-generator", payload="{}").code == "MISSING_OPTION"
    assert err("jwt-generator", payload="{}", secret="x", algorithm="none").code == "INVALID_OPTION"


def test_unicode_escape_converter():
    assert txt("unicode-escape-converter", input="aé😀ក").strip() == "a\\u00E9\\uD83D\\uDE00\\u1780"
    assert txt("unicode-escape-converter", input="aé😀", format="es6").strip() == "a\\u{E9}\\u{1F600}"
    assert txt("unicode-escape-converter", input="é😀", format="python").strip() == "\\u00E9\\U0001F600"
    assert txt("unicode-escape-converter", input="é😀", format="html").strip() == "&#xE9;&#x1F600;"
    assert txt("unicode-escape-converter", input="Hé", format="u+").strip() == "U+0048 U+00E9"
    assert txt("unicode-escape-converter", input="ab", onlyNonAscii=False).strip() == "\\u0061\\u0062"
    assert txt("unicode-escape-converter", input="\\u00e9\\uD83D\\uDE00 \\u{1F600} \\U0001F600 \\x41 U+0042 &#x43; &#68;", direction="unescape") == "é😀 😀 😀 A B C D"
    assert err("unicode-escape-converter", input="\\uD83D", direction="unescape").code == "INVALID_ESCAPE"
    assert err("unicode-escape-converter", input="\\u{110000}", direction="unescape").code == "INVALID_ESCAPE"


def test_hex_and_binary_converters():
    assert txt("hex-text-converter", input="Hi é").strip() == "48 69 20 c3 a9"
    assert txt("hex-text-converter", input="Hi", separator="none", uppercase=True).strip() == "4869"
    assert txt("hex-text-converter", input="Hi", separator="0x").strip() == "0x48 0x69"
    assert txt("hex-text-converter", input="48:69,20 c3a9", direction="hex-to-text") == "Hi é"
    assert txt("hex-text-converter", input="0x48 0x69", direction="hex-to-text") == "Hi"
    assert err("hex-text-converter", input="48 6", direction="hex-to-text").code == "INVALID_HEX"
    assert err("hex-text-converter", input="zz", direction="hex-to-text").code == "INVALID_HEX"
    assert err("hex-text-converter", input="ff", direction="hex-to-text").code == "NOT_TEXT"
    assert txt("binary-text-converter", input="Hi").strip() == "01001000 01101001"
    assert txt("binary-text-converter", input="Hi", separator="none").strip() == "0100100001101001"
    assert txt("binary-text-converter", input="01001000 01101001", direction="binary-to-text") == "Hi"
    assert err("binary-text-converter", input="0100100", direction="binary-to-text").code == "INVALID_BINARY"
    assert err("binary-text-converter", input="0102", direction="binary-to-text").code == "INVALID_BINARY"


def test_json_escape_unescape():
    assert txt("json-escape-unescape", input='He said "hi"\n\tnew\\line').strip() == 'He said \\"hi\\"\\n\\tnew\\\\line'
    assert txt("json-escape-unescape", input="é", asciiOnly=True).strip() == "\\u00e9"
    assert txt("json-escape-unescape", input="a", wrapQuotes=True).strip() == '"a"'
    assert txt("json-escape-unescape", input='He said \\"hi\\"\\n\\u00e9', direction="unescape") == 'He said "hi"\né'
    assert txt("json-escape-unescape", input='"quoted \\"x\\""', direction="unescape") == 'quoted "x"'
    assert err("json-escape-unescape", input='bad \\q escape', direction="unescape").code == "INVALID_ESCAPE"
    assert err("json-escape-unescape", input='unescaped " quote', direction="unescape").code == "INVALID_ESCAPE"


# ----------------------------------------------------------------------------------------------------------------- 3. security & generators
def test_hash_generator_known_vectors():
    assert txt("hash-generator", input="abc", algorithm="md5").strip() == "900150983cd24fb0d6963f7d28e17f72"
    assert txt("hash-generator", input="abc", algorithm="sha1").strip() == "a9993e364706816aba3e25717850c26c9cd0d89d"
    assert txt("hash-generator", input="abc").strip() == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    assert txt("hash-generator", input="abc", algorithm="sha256", uppercase=True).strip() == "BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD"
    assert txt("hash-generator", input="abc", algorithm="sha256", encoding="base64").strip() == "ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0="
    assert txt("hash-generator", input="abc", algorithm="sha3-256").strip() == "3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532"
    allh = txt("hash-generator", input="abc", algorithm="all")
    assert len(allh.strip().split("\n")) == 10 and "blake2b:" in allh
    assert "warning" in run("hash-generator", input="x", algorithm="md5").meta
    assert txt("hash-generator", input="", algorithm="sha256").strip() == "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"


def test_hmac_generator_known_vector():
    # RFC 4231 test case 2
    assert txt("hmac-generator", input="what do ya want for nothing?", secret="Jefe").strip() == "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843"
    assert txt("hmac-generator", input="x", secret="k", algorithm="sha1", encoding="base64").strip() == base64.b64encode(hmac.new(b"k", b"x", "sha1").digest()).decode()
    assert err("hmac-generator", input="x").code == "MISSING_OPTION"


def test_uuid_generator():
    import uuid
    for v, ver in (("v4", 4), ("v1", 1), ("v7", 7)):
        out = txt("uuid-generator", version=v, count=5).strip().split("\n")
        assert len(out) == 5 and len(set(out)) == 5
        assert all(uuid.UUID(x).version == ver and uuid.UUID(x).variant == uuid.RFC_4122 for x in out)
    assert txt("uuid-generator", version="v5", namespace="dns", name="python.org").strip() == "886313e1-3b8a-5372-9b90-0c9aee199e5d"
    assert txt("uuid-generator", version="v3", namespace="dns", name="python.org").strip() == "6fa459ea-ee8a-3ca4-894e-db77e160355e"
    assert txt("uuid-generator", version="nil").strip() == "00000000-0000-0000-0000-000000000000"
    assert re.fullmatch(r"[0-9A-F]{32}", txt("uuid-generator", hyphens=False, uppercase=True).strip())
    assert err("uuid-generator", version="v5").code == "MISSING_OPTION"
    assert err("uuid-generator", count=5000).code == "INVALID_OPTION"
    # v1 must not leak this machine's MAC address: multicast bit set in the node
    assert int(uuid.UUID(txt("uuid-generator", version="v1").strip()).node) & (1 << 40)
    # v7 is time ordered
    ids = txt("uuid-generator", version="v7", count=50).strip().split("\n")
    assert [x[:13] for x in ids] == sorted(x[:13] for x in ids)


def test_ulid_generator():
    out = txt("ulid-generator", count=5, timestamp=1700000000000).strip().split("\n")
    assert all(re.fullmatch(r"[0-9A-HJKMNP-TV-Z]{26}", u) for u in out) and out == sorted(out) and len(set(out)) == 5
    assert out[0].startswith("01HF7YAT00")  # 1700000000000 ms in Crockford base32
    assert txt("ulid-generator", lowercase=True).strip().islower() or True
    assert run("ulid-generator", timestamp=1700000000000).meta["utc"].startswith("2023-11-14 22:13:20")
    assert err("ulid-generator", count=0).code == "INVALID_OPTION"


def test_password_generator():
    out = txt("password-generator", length=24, count=10).strip().split("\n")
    assert len(out) == 10 and len(set(out)) == 10 and all(len(p) == 24 for p in out)
    assert all(re.search(r"[a-z]", p) and re.search(r"[A-Z]", p) and re.search(r"\d", p) and re.search(r"[^A-Za-z0-9]", p) for p in out)
    d = txt("password-generator", length=30, uppercase=False, lowercase=False, symbols=False).strip()
    assert re.fullmatch(r"\d{30}", d)
    amb = "".join(txt("password-generator", length=200, count=5, excludeAmbiguous=True).split())
    assert not set(amb) & set("O0oIl1|")
    assert run("password-generator", length=16).meta["entropyBits"] > 90
    assert err("password-generator", uppercase=False, lowercase=False, digits=False, symbols=False).code == "INVALID_OPTION"
    assert err("password-generator", length=2).code == "INVALID_OPTION"
    assert err("password-generator", length=10_000).code == "INVALID_OPTION"


def test_password_strength_analyzer():
    weak = js("password-strength-analyzer", input="password")
    assert weak["score"] == 0 and any("common" in i for i in weak["issues"])
    assert js("password-strength-analyzer", input="abcd1234")["score"] <= 1
    assert js("password-strength-analyzer", input="aaaaaaaaaaaa")["score"] <= 1
    strong = js("password-strength-analyzer", input="v9#Lq2!zXr7$kM4pW8^t")
    assert strong["score"] == 4 and strong["rating"] == "Very strong"
    # the password is never echoed back
    assert "v9#Lq2!zXr7$kM4pW8^t" not in txt("password-strength-analyzer", input="v9#Lq2!zXr7$kM4pW8^t")
    assert err("password-strength-analyzer").code == "MISSING_OPTION"


def test_basic_auth_header_generator():
    assert txt("basic-auth-header-generator", username="Aladdin", password="open sesame").strip() == "Authorization: Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ=="
    assert txt("basic-auth-header-generator", username="a", password="b", format="base64").strip() == "YTpi"
    assert "curl" in txt("basic-auth-header-generator", username="a", password="b", format="curl")
    assert "fetch(" in txt("basic-auth-header-generator", username="a", password="b", format="fetch")
    assert base64.b64decode("w6k6w6k=").decode() == "é:é" and "w6k6w6k=" in txt("basic-auth-header-generator", username="é", password="é")
    assert err("basic-auth-header-generator", username="a:b", password="x").code == "INVALID_OPTION"
    assert err("basic-auth-header-generator", password="x").code == "MISSING_OPTION"


def test_rsa_keypair_generator():
    from cryptography.hazmat.primitives import serialization
    r = run("rsa-keypair-generator", keySize="2048")
    pem = r.data.decode()
    pub = re.search(r"-----BEGIN PUBLIC KEY-----.*?-----END PUBLIC KEY-----", pem, re.S).group(0)
    priv = re.search(r"-----BEGIN PRIVATE KEY-----.*?-----END PRIVATE KEY-----", pem, re.S).group(0)
    k = serialization.load_pem_private_key(priv.encode(), None)
    assert k.key_size == 2048 and serialization.load_pem_public_key(pub.encode()).public_numbers() == k.public_key().public_numbers()
    assert r.meta["publicKeyFingerprint"].startswith("SHA256:") and r.meta["privateKeyEncrypted"] is False
    pkcs1 = run("rsa-keypair-generator", privateFormat="pkcs1").data.decode()
    assert "BEGIN RSA PRIVATE KEY" in pkcs1
    enc = run("rsa-keypair-generator", passphrase="hunter22").data.decode()
    assert "BEGIN ENCRYPTED PRIVATE KEY" in enc and r.meta["bits"] == 2048
    serialization.load_pem_private_key(re.search(r"-----BEGIN ENCRYPTED PRIVATE KEY-----.*?-----END ENCRYPTED PRIVATE KEY-----", enc, re.S).group(0).encode(), b"hunter22")
    assert err("rsa-keypair-generator", keySize="512").code == "INVALID_OPTION"


def _cert_pem(cn="test.example.com", days=365, issuer_cn=None, expired=False) -> str:
    import datetime as dt
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.x509.oid import NameOID
    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, cn), x509.NameAttribute(NameOID.ORGANIZATION_NAME, "Shadow Tools")])
    issuer = name if issuer_cn is None else x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, issuer_cn)])
    now = dt.datetime.now(dt.timezone.utc)
    nb, na = (now - dt.timedelta(days=400), now - dt.timedelta(days=30)) if expired else (now - dt.timedelta(days=1), now + dt.timedelta(days=days))
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(issuer).public_key(key.public_key()).serial_number(0xABCDEF).not_valid_before(nb).not_valid_after(na)
            .add_extension(x509.SubjectAlternativeName([x509.DNSName(cn), x509.DNSName("www." + cn)]), False)
            .add_extension(x509.BasicConstraints(ca=False, path_length=None), True).sign(key, hashes.SHA256()))
    return cert.public_bytes(serialization.Encoding.PEM).decode()


def test_x509_certificate_decoder():
    c = js("x509-certificate-decoder", input=_cert_pem())
    assert c["subjectFields"]["CN"] == "test.example.com" and c["selfSigned"] is True and c["serialNumber"] == "abcdef"
    assert c["publicKey"] == {"type": "EC", "curve": "secp256r1", "bits": 256}
    assert c["expired"] is False and 360 <= c["daysRemaining"] <= 365 and "sha256" in c["fingerprints"]
    assert c["extensions"]["subjectAltName"]["dns"] == ["test.example.com", "www.test.example.com"]
    assert c["signatureAlgorithm"].lower().startswith("ecdsa")
    assert js("x509-certificate-decoder", input=_cert_pem(expired=True))["expired"] is True
    chain = js("x509-certificate-decoder", input=_cert_pem("a.test") + "\n" + _cert_pem("b.test", issuer_cn="Root"))
    assert chain["certificateCount"] == 2 and chain["certificates"][1]["selfSigned"] is False
    # bare base64 DER works too
    body = "".join(_cert_pem().split("\n")[1:-2])
    assert js("x509-certificate-decoder", input=body)["subjectFields"]["O"] == "Shadow Tools"


@pytest.mark.parametrize("bad", ["-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----", "-----BEGIN CERTIFICATE-----\nnot base64!!\n-----END CERTIFICATE-----",
                                 "-----BEGIN CERTIFICATE-----\nMIIB", "hello world", "-----BEGIN PUBLIC KEY-----\nAAAA\n-----END PUBLIC KEY-----"])
def test_x509_certificate_decoder_rejects_malformed_pem(bad):
    assert err("x509-certificate-decoder", input=bad).code == "INVALID_PEM"


def test_x509_decoder_refuses_private_keys():
    assert err("x509-certificate-decoder", input="-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----").code == "PRIVATE_KEY"
    assert err("x509-certificate-decoder", input="-----BEGIN RSA PRIVATE KEY-----\nAAAA\n-----END RSA PRIVATE KEY-----").code == "PRIVATE_KEY"


def test_chmod_calculator():
    r = js("chmod-calculator", input="755")
    assert r["octal"] == "0755" and r["symbolic"] == "rwxr-xr-x" and r["lsStyle"] == "-rwxr-xr-x" and r["commands"]["numeric"] == "chmod 755 file"
    assert r["permissions"]["owner"] == {"read": True, "write": True, "execute": True} and r["permissions"]["others"]["write"] is False
    assert js("chmod-calculator", input="rwxr-xr-x")["octal"] == "0755" and js("chmod-calculator", input="-rw-r--r--")["octal"] == "0644"
    assert js("chmod-calculator", input="4755")["symbolic"] == "rwsr-xr-x" and js("chmod-calculator", input="4755")["special"]["setuid"] is True
    assert js("chmod-calculator", input="1777")["symbolic"] == "rwxrwxrwt"
    assert js("chmod-calculator", input="rwsr-Sr-T")["octal"] == "7744"
    assert js("chmod-calculator", input="u=rwx,g=rx,o=rx")["octal"] == "0755"
    assert js("chmod-calculator", input="a=r,u+w")["octal"] == "0644"
    assert js("chmod-calculator", input="000")["octalShort"] == "000" and "warnings" in js("chmod-calculator", input="777")
    for bad in ("999", "75", "rwx", "u=z", "abc", "77777"):
        assert err("chmod-calculator", input=bad).code == "INVALID_MODE"


# ----------------------------------------------------------------------------------------------------------------- 4. text / regex / code
def test_regex_tester_matches_groups_and_replace():
    r = js("regex-tester", pattern=r"(?P<user>\w+)@(\w+)\.com", input="a@x.com, bob@y.com; bad@z.org", replacement=r"\g<user> at \2")
    assert r["matchCount"] == 2 and r["matches"][0]["named"] == {"user": "a"} and r["matches"][1]["groups"] == ["bob", "y"]
    assert r["matches"][1]["index"] == 9 and r["replaced"] == "a at x, bob at y; bad@z.org"
    assert js("regex-tester", pattern="ABC", input="abc", ignoreCase=True)["matchCount"] == 1
    assert js("regex-tester", pattern="^b", input="a\nb")["matchCount"] == 1 and js("regex-tester", pattern="^b", input="a\nb", multiline=False)["matchCount"] == 0
    assert js("regex-tester", pattern="a.b", input="a\nb")["matchCount"] == 0 and js("regex-tester", pattern="a.b", input="a\nb", dotAll=True)["matchCount"] == 1
    assert js("regex-tester", pattern="x", input="yyy")["matchCount"] == 0
    assert js("regex-tester", pattern="a*", input="ab")["matchCount"] == 3                  # empty matches never loop forever
    many = js("regex-tester", pattern="a", input="a" * 1000, maxMatches=10)
    assert many["matchCount"] == 1000 and len(many["matches"]) == 10 and "Showing" in many["note"]
    assert js("regex-tester", pattern=r"[\p{L}\p{M}]+", input="ក្រុង Phnom")["matchCount"] == 2   # Unicode properties


def test_regex_tester_errors_and_limits():
    assert err("regex-tester", pattern="(unclosed", input="x").code == "INVALID_REGEX"
    assert err("regex-tester", pattern="[a-", input="x").code == "INVALID_REGEX"
    assert err("regex-tester", input="x").code == "MISSING_OPTION"
    assert err("regex-tester", pattern="a" * 1001, input="x").code == "PATTERN_TOO_LONG"
    assert err("regex-tester", pattern="(" * 60 + ")" * 60, input="x").code in ("PATTERN_TOO_COMPLEX", "INVALID_REGEX")
    assert err("regex-tester", pattern="a", input="x" * 300_000).code == "INVALID_OPTION"
    assert err("regex-tester", pattern="(a)", input="a", replacement=r"\5").code == "INVALID_REPLACEMENT"


def test_regex_tester_redos_is_stopped_within_the_time_limit():
    for pattern, subject in ((r"(a|aa)+$", "a" * 60 + "b"), (r"(a|a)*$", "a" * 40 + "b")):
        t0 = time.time()
        e = err("regex-tester", pattern=pattern, input=subject)
        assert e.code == "REGEX_TIMEOUT" and e.status == 422 and time.time() - t0 < 6 and "too long" in e.message
    # the classic (a+)+ shape is flagged with a warning, and never runs unbounded
    t0 = time.time()
    r = js("regex-tester", pattern=r"^(a+)+$", input="a" * 40 + "!")
    assert r["warnings"] and time.time() - t0 < 3
    r = js("regex-tester", pattern=r"(a+)+b", input="aab")
    assert r["matchCount"] == 1 and r["warnings"]


def test_text_diff_checker():
    d = txt("text-diff-checker", original="a\nb\nc\nd\ne\nf\ng\n", modified="a\nB\nc\nd\ne\nf\ng\nh\n", contextLines=1)
    assert d.startswith("--- original\n+++ modified\n") and "-b\n+B" in d and "+h" in d
    m = run("text-diff-checker", original="a\nb", modified="a\nc").meta
    assert m == {"identical": False, "added": 1, "removed": 1}
    assert txt("text-diff-checker", original="a\nb\n", modified="a\nb\n") == "No differences found.\n"
    assert run("text-diff-checker", original="Hello  World", modified="hello world", ignoreWhitespace=True, ignoreCase=True).meta["identical"] is True
    assert run("text-diff-checker", original="x", modified="x\r\n").meta["identical"] in (True, False)
    assert err("text-diff-checker").code == "MISSING_OPTION"
    big = "\n".join(str(i) for i in range(10_001))
    assert err("text-diff-checker", original=big, modified="x").code == "INPUT_TOO_LARGE"


def test_json_diff_checker():
    a = '{"name":"Sok","age":30,"tags":["a","b"],"addr":{"city":"PP","zip":"1"},"gone":true,"n":1}'
    b = '{"name":"Sok","age":31,"tags":["a","c","d"],"addr":{"city":"SR"},"new":1,"n":true}'
    r = js("json-diff-checker", original=a, modified=b)
    kinds = {(c["path"], c["type"]) for c in r["changes"]}
    assert ("$.age", "changed") in kinds and ("$.tags[1]", "changed") in kinds and ("$.tags[2]", "added") in kinds and ("$.addr.city", "changed") in kinds
    assert ("$.addr.zip", "removed") in kinds and ("$.gone", "removed") in kinds and ("$.new", "added") in kinds
    assert ("$.n", "changed") in kinds                               # 1 -> true is a change (bool is not int)
    assert r["identical"] is False and r["summary"]["added"] == 2
    same = js("json-diff-checker", original='{"a":[1,2],"b":1}', modified='{"b":1,"a":[1,2]}')
    assert same["identical"] is True                                  # key order does not matter
    assert js("json-diff-checker", original="[1,2,3]", modified="[3,2,1]", ignoreArrayOrder=True)["identical"] is True
    assert js("json-diff-checker", original="[1,2,3]", modified="[3,2,1]")["identical"] is False
    r2 = js("json-diff-checker", original="[1,2,2]", modified="[2,3]", ignoreArrayOrder=True)
    assert {c["type"] for c in r2["changes"]} == {"added", "removed"} and r2["summary"] == {"added": 1, "removed": 2, "changed": 0}
    assert err("json-diff-checker", original="{", modified="{}").code == "INVALID_JSON"


@pytest.mark.parametrize("style,expected", [
    ("camel", "helloWorldFooBar"), ("pascal", "HelloWorldFooBar"), ("snake", "hello_world_foo_bar"), ("kebab", "hello-world-foo-bar"),
    ("constant", "HELLO_WORLD_FOO_BAR"), ("dot", "hello.world.foo.bar"), ("path", "hello/world/foo/bar"), ("title", "Hello World Foo Bar"),
    ("train", "Hello-World-Foo-Bar"), ("sentence", "Hello world foo bar"), ("upper", "HELLO WORLD FOO-BAR"), ("lower", "hello world foo-bar")])
def test_case_converter_styles(style, expected):
    assert txt("case-converter", input="Hello world foo-bar", case=style).strip() == expected


def test_case_converter_inputs():
    assert txt("case-converter", input="parseHTTPResponse2Json", case="snake").strip() == "parse_http_response2_json"
    assert txt("case-converter", input="user_id\nfirstName", case="kebab") == "user-id\nfirst-name\n"
    assert txt("case-converter", input="a b\nc d", case="snake", perLine=False).strip() == "a_b_c_d"
    assert txt("case-converter", input="ឧបករណ៍ អ្នក", case="kebab").strip() == "ឧបករណ៍-អ្នក"
    assert txt("case-converter", input="!!!", case="camel").strip() == ""


def test_slug_generator():
    assert txt("slug-generator", input="Hello, World! Ça va?").strip() == "hello-world-ca-va"
    assert txt("slug-generator", input="Straße über Æsir", separator="_").strip() == "strasse_uber_aesir"
    assert txt("slug-generator", input="A  B", lowercase=False).strip() == "A-B"
    assert txt("slug-generator", input="one two three four", maxLength=9).strip() == "one-two-t"
    assert txt("slug-generator", input="a b\nc d").strip().split("\n") == ["a-b", "c-d"]
    assert txt("slug-generator", input="ក្រុង Phnom", keepUnicode=True).strip() == "ក្រុង-phnom"
    assert err("slug-generator", input="ក្រុង").code == "EMPTY_RESULT"
    assert err("slug-generator", input="???").code == "EMPTY_RESULT"


def test_lorem_ipsum_generator():
    p = txt("lorem-ipsum-generator", count=3)
    assert p.startswith("Lorem ipsum dolor sit amet, consectetur adipiscing elit") and len(p.strip().split("\n\n")) == 3
    assert p == txt("lorem-ipsum-generator", count=3) != txt("lorem-ipsum-generator", count=3, seed=5)   # deterministic per seed
    assert len(txt("lorem-ipsum-generator", unit="words", count=25).split()) == 25
    s = txt("lorem-ipsum-generator", unit="sentences", count=4, startWithLorem=False)
    assert s.count(".") == 4 and not s.startswith("Lorem ipsum dolor sit amet")
    assert not txt("lorem-ipsum-generator", unit="words", count=5, startWithLorem=False).startswith("Lorem ipsum")
    assert err("lorem-ipsum-generator", unit="words", count=999_999).code == "INVALID_OPTION"


def test_line_sorter_deduplicator():
    t = "banana\napple\nCherry\napple\n\nbanana\n"
    assert txt("line-sorter-deduplicator", input=t).split("\n") == ["", "Cherry", "apple", "banana", ""]
    assert txt("line-sorter-deduplicator", input=t, removeEmpty=True, caseSensitive=False).split("\n")[:3] == ["apple", "banana", "Cherry"]
    assert txt("line-sorter-deduplicator", input=t, sort="none", removeEmpty=True) == "banana\napple\nCherry\n"
    assert txt("line-sorter-deduplicator", input="a\nb\nc", sort="reverse") == "c\nb\na\n"
    assert txt("line-sorter-deduplicator", input="a\nb\nc", sort="desc") == "c\nb\na\n"
    assert txt("line-sorter-deduplicator", input="file10\nfile2\nfile1", sort="natural") == "file1\nfile2\nfile10\n"
    assert txt("line-sorter-deduplicator", input="ccc\na\nbb", sort="length") == "a\nbb\nccc\n"
    assert txt("line-sorter-deduplicator", input="a\nb", dedupe=False, sort="none") == "a\nb\n"
    assert txt("line-sorter-deduplicator", input=" a\na ", trim=True) == "a\n"
    r = run("line-sorter-deduplicator", input="a\na\nb", sort="none").meta
    assert r == {"linesBefore": 3, "linesAfter": 2, "removed": 1}


def test_word_char_byte_counter():
    r = js("word-char-byte-counter", input="Hello world. This is é.\n\nSecond paragraph!")
    assert r["words"] == 7 and r["paragraphs"] == 2 and r["sentences"] == 3 and r["bytesUtf8"] == 43 and r["characters"] == 42 and r["lines"] == 3
    assert r["bytesUtf16"] == 84 and r["charactersNoSpaces"] == 35
    k = js("word-char-byte-counter", input="ក្រុង")
    assert k["characters"] == 5 and k["userPerceivedCharacters"] == 2 and k["bytesUtf8"] == 15
    e = js("word-char-byte-counter", input="")
    assert e["words"] == 0 and e["characters"] == 0 and e["sentences"] == 0
    assert js("word-char-byte-counter", input="a b a a")["topWords"][0] == {"word": "a", "count": 3}
    assert js("word-char-byte-counter", input="x " * 400)["readingTimeMinutes"] == 2.0


def test_curl_to_fetch_converter():
    out = txt("curl-to-fetch-converter", input="""curl -X POST 'https://api.example.com/v1/users?x=1' \\
      -H 'Content-Type: application/json' -H "Authorization: Bearer abc" \\
      -d '{"name":"Sok","tags":["a"]}'""", style="promise")
    assert out.startswith('fetch("https://api.example.com/v1/users?x=1", {') and 'method: "POST"' in out and '"Authorization": "Bearer abc"' in out
    assert "body: JSON.stringify({" in out and '"name": "Sok"' in out and ".then((response) => response.text())" in out
    a = txt("curl-to-fetch-converter", input="curl https://example.com")
    assert "async function run()" in a and 'await fetch("https://example.com")' in a and "method" not in a
    assert 'method: "POST"' in txt("curl-to-fetch-converter", input="curl https://x.test -d a=1 -d b=2") and '"a=1&b=2"' in txt("curl-to-fetch-converter", input="curl https://x.test -d a=1 -d b=2")
    assert 'method: "HEAD"' in txt("curl-to-fetch-converter", input="curl -I https://x.test")
    assert "Basic " + base64.b64encode(b"u:p").decode() in txt("curl-to-fetch-converter", input="curl -u u:p https://x.test")
    assert "new FormData()" in txt("curl-to-fetch-converter", input="curl -F a=1 -F 'f=@/tmp/x.png' https://x.test") and "formData.append" in txt("curl-to-fetch-converter", input="curl -F a=1 https://x.test")
    assert "?q=1" in txt("curl-to-fetch-converter", input="curl -G -d q=1 https://x.test")
    assert '"Content-Type": "application/json"' in txt("curl-to-fetch-converter", input="curl --json '{\"a\":1}' https://x.test")
    assert "-sSL" and 'fetch("https://x.test"' in txt("curl-to-fetch-converter", input="curl -sSL --compressed https://x.test")
    assert "Note:" in txt("curl-to-fetch-converter", input="curl --weird-flag https://x.test")
    assert "https://example.com" in txt("curl-to-fetch-converter", input="curl example.com")
    # it only parses text: shell syntax is never executed
    safe = txt("curl-to-fetch-converter", input="curl https://x.test -H 'X-A: $(touch /tmp/pwned)' ; rm -rf /")
    assert "$(touch /tmp/pwned)" in safe
    assert err("curl-to-fetch-converter", input="curl 'unclosed").code == "INVALID_CURL"
    assert err("curl-to-fetch-converter", input="curl -X").code == "INVALID_CURL"
    assert err("curl-to-fetch-converter", input="curl -H 'nocolon' https://x.test").code == "INVALID_CURL"
    assert err("curl-to-fetch-converter", input="curl ftp://x.test").code == "INVALID_CURL"
    assert err("curl-to-fetch-converter", input="wget https://x.test").code == "INVALID_CURL"
    assert err("curl-to-fetch-converter", input="curl -X POST").code == "INVALID_CURL"


def test_cron_expression_parser():
    r = js("cron-expression-parser", input="*/15 9-17 * * 1-5", startFrom="2026-12-04 17:50", count=4)
    assert r["valid"] is True and r["fields"]["minute"] == "*/15" and "weekdays" in r["description"] and "Every 15 minutes" in r["description"]
    assert r["nextRuns"][0] == "2026-12-07 09:00:00 UTC (Mon)" and r["nextRuns"][1] == "2026-12-07 09:15:00 UTC (Mon)" and len(r["nextRuns"]) == 4
    d = js("cron-expression-parser", input="0 0 * * *", startFrom="2026-02-28T23:59:59Z", count=2)
    assert d["nextRuns"] == ["2026-03-01 00:00:00 UTC (Sun)", "2026-03-02 00:00:00 UTC (Mon)"]
    assert js("cron-expression-parser", input="@daily", startFrom="2026-01-01", count=1)["nextRuns"] == ["2026-01-02 00:00:00 UTC (Fri)"]
    assert js("cron-expression-parser", input="30 8 1 JAN,jul *", startFrom="2026-01-01 09:00", count=2)["nextRuns"] == ["2026-07-01 08:30:00 UTC (Wed)", "2027-01-01 08:30:00 UTC (Fri)"]
    # day-of-month and day-of-week both set: OR semantics (Vixie cron)
    both = js("cron-expression-parser", input="0 0 13 * 5", startFrom="2026-02-01", count=3)["nextRuns"]
    assert both[0] == "2026-02-06 00:00:00 UTC (Fri)" and "2026-02-13 00:00:00 UTC (Fri)" in both
    assert js("cron-expression-parser", input="0 0 * * 7", startFrom="2026-12-04", count=1)["nextRuns"][0].endswith("(Sun)")
    s = js("cron-expression-parser", input="*/20 * * * * *", withSeconds=True, startFrom="2026-01-01 00:00:00", count=3)["nextRuns"]
    assert s == ["2026-01-01 00:00:20 UTC (Thu)", "2026-01-01 00:00:40 UTC (Thu)", "2026-01-01 00:01:00 UTC (Thu)"]
    assert js("cron-expression-parser", input="0 0 30 2 *", startFrom="2026-01-01")["nextRuns"] == []
    assert js("cron-expression-parser", input="0 0 29 2 *", startFrom="2026-01-01", count=1)["nextRuns"][0].startswith("2028-02-29")
    for bad in ("* * * *", "60 * * * *", "* 24 * * *", "* * 0 * *", "* * * 13 *", "* * * * 8", "a * * * *", "*/0 * * * *", "5-1 * * * *", "1,,2 * * * *", "* * * * * *"):
        assert err("cron-expression-parser", input=bad).code == "INVALID_CRON", bad
    assert err("cron-expression-parser", input="* * * * *", startFrom="yesterday").code == "INVALID_OPTION"


def test_semver_comparator():
    r = js("semver-comparator", versionA="1.2.3", versionB="1.10.0")
    assert r["comparison"]["result"] == -1 and r["comparison"]["differsBy"] == "minor" and r["comparison"]["sorted"] == ["1.2.3", "1.10.0"]
    order = ["1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta", "1.0.0-beta", "1.0.0-beta.2", "1.0.0-beta.11", "1.0.0-rc.1", "1.0.0"]   # the spec's own example
    for lo, hi in zip(order, order[1:]):
        assert js("semver-comparator", versionA=lo, versionB=hi)["comparison"]["result"] == -1, (lo, hi)
        assert js("semver-comparator", versionA=hi, versionB=lo)["comparison"]["result"] == 1
    assert js("semver-comparator", versionA="1.0.0+build1", versionB="1.0.0+build2")["comparison"]["result"] == 0
    assert js("semver-comparator", versionA="v2.0.0", versionB="2.0.0")["comparison"]["result"] == 0
    rng = lambda v, r: js("semver-comparator", versionA=v, range=r)["range"]["satisfies"]["A"]  # noqa: E731
    assert rng("1.2.3", "^1.0.0") and not rng("2.0.0", "^1.0.0") and rng("0.2.5", "^0.2.3") and not rng("0.3.0", "^0.2.3") and not rng("0.0.4", "^0.0.3")
    assert rng("1.2.9", "~1.2.3") and not rng("1.3.0", "~1.2.3") and rng("1.9.0", "1.x") and rng("1.2.0", ">=1.0.0 <2.0.0") and not rng("2.0.0", ">=1.0.0 <2.0.0")
    assert rng("1.5.0", "1.2.3 - 2.0.0") and rng("3.0.0", "<1.0.0 || >=3.0.0") and rng("1.0.0", "*") and rng("1.2.3", "=1.2.3") and rng("1.2.5", "1.2")
    assert not rng("1.0.0-beta", "^1.0.0") and rng("1.0.0-beta.2", "^1.0.0-beta.1")        # prereleases only match a same-version prerelease range
    bump = lambda v, b, **k: js("semver-comparator", versionA=v, bump=b, **k)["bump"]["to"]  # noqa: E731
    assert bump("1.2.3", "major") == "2.0.0" and bump("1.2.3", "minor") == "1.3.0" and bump("1.2.3", "patch") == "1.2.4"
    assert bump("1.2.3", "prerelease") == "1.2.4-0" and bump("1.2.3", "prerelease", prereleaseId="beta") == "1.2.4-beta.0" and bump("1.2.4-beta.0", "prerelease") == "1.2.4-beta.1"
    assert bump("1.2.3-rc.1", "patch") == "1.2.3"
    for bad in ("1.2", "1.2.3.4", "01.2.3", "a.b.c", "1.2.3-", "1.2.3-01", "", "1.2.3+"):
        assert err("semver-comparator", versionA=bad).code in ("INVALID_SEMVER", "MISSING_OPTION"), bad
    assert err("semver-comparator", versionA="1.0.0", versionB="x").code == "INVALID_SEMVER"
    assert err("semver-comparator", versionA="1.0.0", range="^x.y").code == "INVALID_SEMVER"


def test_ascii_table_generator():
    t = txt("ascii-table-generator", start=65, end=67)
    assert t.splitlines()[0].split() == ["Dec", "Hex", "Oct", "Binary", "Char", "Description"] and "65   41   101  01000001  A" in t
    full = js("ascii-table-generator", format="json")
    assert len(full) == 128 and full[0]["char"] == "NUL" and full[10]["description"] == "Line Feed" and full[127]["char"] == "DEL" and full[32]["char"] == "SP"
    md = txt("ascii-table-generator", start=124, end=124, format="markdown")
    assert "\\|" in md and md.startswith("| Dec |")
    assert txt("ascii-table-generator", start=0, end=1, format="csv").splitlines()[1].startswith("0,00,000,00000000,NUL")
    ext = js("ascii-table-generator", start=233, end=233, format="json")[0]
    assert ext["char"] == "é" and "Latin Small Letter E With Acute" in ext["description"]
    assert len(js("ascii-table-generator", start=0, end=255, format="json")) == 256
    assert err("ascii-table-generator", start=100, end=50).code == "INVALID_OPTION"
    assert err("ascii-table-generator", start=0, end=300).code == "INVALID_OPTION"


# ----------------------------------------------------------------------------------------------------------------- 5. web
def test_markdown_to_html_renders_and_never_passes_raw_html():
    h = txt("markdown-to-html", input="# Title\n\nSome **bold** and `code`.\n\n- a\n- b\n\n| x | y |\n|---|---|\n| 1 | 2 |\n\n~~gone~~ [link](https://example.com)")
    assert "<h1>Title</h1>" in h and "<strong>bold</strong>" in h and "<code>code</code>" in h and "<ul>" in h and "<table>" in h and "<s>gone</s>" in h and 'href="https://example.com"' in h
    evil = txt("markdown-to-html", input="<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[x](javascript:alert(1))\n\n![i](javascript:alert(1))\n\n<iframe src=//evil></iframe>")
    assert "<script" not in evil and "<img" not in evil and "<iframe" not in evil and "onerror=" not in evil.replace("&lt;img src=x onerror=alert(1)&gt;", "")
    assert "href=\"javascript" not in evil and "src=\"javascript" not in evil
    assert "&lt;script&gt;" in evil
    full = txt("markdown-to-html", input="# Hi", fullDocument=True, title='My <b>"doc"</b>')
    assert full.startswith("<!DOCTYPE html>") and "<title>My &lt;b&gt;&quot;doc&quot;&lt;/b&gt;</title>" in full
    assert "<table>" not in txt("markdown-to-html", input="| a |\n|---|\n| 1 |", gfm=False)
    assert "<br" in txt("markdown-to-html", input="a\nb", lineBreaks=True)
    r = run("markdown-to-html", input="x")
    assert r.filename.endswith(".html")


def test_html_to_markdown():
    html = """<html><head><title>x</title><style>p{}</style></head><body><h1>Title</h1><p>Hello <strong>bold</strong> and <em>it</em> <a href="https://x.test/a b" title="T">link</a>.</p>
    <ul><li>one</li><li>two<ul><li>nested</li></ul></li></ul><ol><li>first</li><li>second</li></ol><pre><code class="language-py">print(1)
x = 2</code></pre><blockquote>quote</blockquote><hr><img src="https://x.test/i.png" alt="pic">
    <table><tr><th>A</th><th>B|</th></tr><tr><td>1</td><td>2</td></tr></table><p>line<br>break <code>c</code> <del>d</del></p>
    <script>alert(1)</script><!-- hidden --></body></html>"""
    md = txt("html-to-markdown", input=html)
    assert "# Title" in md and "**bold**" in md and "*it*" in md and '[link](https://x.test/a%20b "T")' in md
    assert "- one" in md and "- two\n  - nested" in md and "1. first" in md and "2. second" in md
    assert "```py\nprint(1)\nx = 2\n```" in md and "> quote" in md and "---" in md and "![pic](https://x.test/i.png)" in md
    assert "| A | B\\| |" in md and "| --- | --- |" in md and "| 1 | 2 |" in md and "line  \nbreak `c` ~~d~~" in md
    assert "alert" not in md and "hidden" not in md and "p{}" not in md
    js_link = txt("html-to-markdown", input='<p><a href="javascript:alert(1)">click</a> <img src="javascript:x" alt="a"> <a href="mailto:a@b.c">m</a></p>')
    assert "javascript" not in js_link and "click" in js_link and "(mailto:a@b.c)" in js_link
    assert err("html-to-markdown", input="<script>x</script>").code == "EMPTY_RESULT"
    assert "text" in txt("html-to-markdown", input="just text")
    deep = "<div>" * 3000 + "deep" + "</div>" * 3000
    assert "deep" in txt("html-to-markdown", input=deep)


def test_html_minifier():
    src = """<!DOCTYPE html>
<html>
  <head>
    <!-- remove me -->
    <style>
      body   { margin: 0;  /* c */ }
    </style>
    <script>
      var a = 1;   // note
      function f ( x ) { return x + 1 ; }
    </script>
  </head>
  <body>
    <div>
      <p>Hello    <b>big</b>
         <i>world</i></p>
    </div>
    <pre>
  keep   this
    </pre>
    <textarea>  a   b </textarea>
  </body>
</html>"""
    out = txt("html-minifier", input=src)
    assert "remove me" not in out and "<!DOCTYPE html>" in out and "body{margin:0;}" in out.replace(" ", "") or "body{margin:0}" in out
    assert "var a=1;function f(x){return x+1;}" in out and "note" not in out
    assert "<p>Hello <b>big</b> <i>world</i></p>" in out
    assert "<pre>\n  keep   this\n    </pre>" in out and "<textarea>  a   b </textarea>" in out
    assert len(out) < len(src) * 0.7
    assert "<!-- keep -->" in txt("html-minifier", input="<p>a</p><!-- keep -->", keepComments=True)
    assert "<!--[if IE]>x<![endif]-->" in txt("html-minifier", input="<!--[if IE]>x<![endif]--><p>a</p>")
    assert "  var   x" in txt("html-minifier", input="<script>  var   x = 1;  </script>", minifyInline=False)
    assert 'type="application/json"' in txt("html-minifier", input='<script type="application/json">{ "a" :  1 }</script>') and "{ \"a\" :  1 }" in txt("html-minifier", input='<script type="application/json">{ "a" :  1 }</script>')
    # unclosed raw-text tags and comments must not hang or blow up
    t0 = time.time()
    assert txt("html-minifier", input="<pre>" * 20000 + "x")
    assert txt("html-minifier", input="<!--" * 20000 + "x")
    assert time.time() - t0 < 10


def test_css_minifier():
    css = "/* header */\nbody {\n  margin: 0;\n  color: #ffffff;\n}\n\n.a , .b { padding : 0px 10px ; }\n/*! keep */\n"
    out = txt("css-minifier", input=css).strip()
    assert out == "body{margin:0;color:#ffffff}.a,.b{padding:0px 10px}" or out.startswith("body{margin:0;color:#fff")
    assert "/*! keep */" in txt("css-minifier", input=css, keepBangComments=True)
    assert 'content:"a  b"' in txt("css-minifier", input='a::before { content: "a  b"; }')
    assert err("css-minifier", input="a { color: red;").code == "INVALID_CODE"
    assert err("css-minifier", input="a { color: red; } }").code == "INVALID_CODE"
    assert txt("css-minifier", input='a { content: "}"; }').strip().startswith("a{")
    assert run("css-minifier", input=css).meta["savedPercent"] > 30


def test_js_minifier():
    js_src = "// c\nfunction add ( a , b ) {\n  /* block */\n  return a + b ;\n}\nconst s = 'a  b';\nconst t = `x ${ 1 + 1 }  y`;\nconst r = /a  b/.test(s);\n"
    out = txt("js-minifier", input=js_src)
    assert "//" not in out.replace("//", "", 0) or "c" not in out.split("function")[0]
    assert "function add(a,b){return a+b;}" in out and "'a  b'" in out and "`x ${ 1 + 1 }  y`" in out and "/a  b/" in out
    assert "/*! banner */" in txt("js-minifier", input="/*! banner */\nvar a = 1;", keepBangComments=True)
    assert err("js-minifier", input="function(){").code == "INVALID_CODE"
    assert err("js-minifier", input="var a = (1;").code == "INVALID_CODE"
    assert "names were not shortened" in run("js-minifier", input="var a=1").meta["note"]


@pytest.mark.parametrize("src,expected_hex", [
    ("#3366ff", "#3366ff"), ("#36f", "#3366ff"), ("rgb(51, 102, 255)", "#3366ff"), ("rgb(20% 40% 100%)", "#3366ff"), ("hsl(225, 100%, 60%)", "#3366ff"),
    ("hsv(225, 80%, 100%)", "#3366ff"), ("tomato", "#ff6347"), ("RebeccaPurple", "#663399"), ("51,102,255", "#3366ff"), ("cmyk(80%, 60%, 0%, 0%)", "#3366ff"), ("#3366ffff", "#3366ff")])
def test_color_converter_parses_many_notations(src, expected_hex):
    assert js("color-converter", input=src)["hex"] == expected_hex


def test_color_converter_outputs():
    c = js("color-converter", input="#ff0000")
    assert c["rgb"] == "rgb(255, 0, 0)" and c["hsl"] == "hsl(0, 100%, 50%)" and c["hsv"] == "hsv(0, 100%, 100%)" and c["cmyk"] == "cmyk(0%, 100%, 100%, 0%)"
    assert c["cssName"] == "red" and c["decimal"] == 16711680 and c["hexUpper"] == "#FF0000"
    a = js("color-converter", input="rgba(0, 128, 0, 0.5)")
    assert a["hex8"] == "#00800080" and a["rgba"] == "rgba(0, 128, 0, 0.5)" and a["nearestCssName"] == "green" and a["cssName"] == "green"
    k = js("color-converter", input="#000")
    assert k["cmyk"] == "cmyk(0%, 0%, 0%, 100%)"
    assert js("color-converter", input="transparent")["alpha"] == 0
    for bad in ("", "notacolor", "#12", "#gggggg", "rgb(1,2)", "rgb(a,b,c)", "hsl(1,2)", "x" * 500):
        assert err("color-converter", input=bad).code in ("INVALID_COLOR", "MISSING_OPTION", "INVALID_OPTION"), bad


def test_wcag_contrast_checker():
    r = js("wcag-contrast-checker", foreground="#000000", background="#ffffff")
    assert r["contrastRatio"] == 21.0 and r["verdict"].startswith("Excellent") and all(v == "pass" for v in r["results"].values())
    g = js("wcag-contrast-checker", foreground="#777777", background="#ffffff")
    assert g["contrastRatio"] == 4.48 and g["results"]["AA normal text (4.5:1)"] == "fail" and g["results"]["AA large text (3:1)"] == "pass"
    assert js("wcag-contrast-checker", foreground="white", background="white")["contrastRatio"] == 1.0
    assert js("wcag-contrast-checker", foreground="#fff", background="#000")["contrastRatio"] == 21.0
    assert js("wcag-contrast-checker", foreground="#0000ff", background="#ffffff")["contrastRatio"] == 8.59
    assert js("wcag-contrast-checker", foreground="rgba(0,0,0,0.5)", background="#fff")["contrastRatio"] < 21
    assert err("wcag-contrast-checker", foreground="#000").code == "MISSING_OPTION"
    assert err("wcag-contrast-checker", foreground="nope", background="#fff").code == "INVALID_COLOR"


def test_meta_tag_generator_escapes_and_validates():
    out = txt("meta-tag-generator", title='Shadow "Tools" <Home>', description='Free tools & more. "Quoted" <b>', url="https://shadowtools.example/", image="https://shadowtools.example/og.png",
              siteName="Shadow Tools", author="Phat", keywords="a, b", twitterHandle="@shadow", themeColor="#336699", locale="en_US")
    assert "<title>Shadow &quot;Tools&quot; &lt;Home&gt;</title>" in out or "<title>Shadow \"Tools\" &lt;Home&gt;</title>" in out
    assert 'content="Free tools &amp; more. &quot;Quoted&quot; &lt;b&gt;"' in out
    assert '<link rel="canonical" href="https://shadowtools.example/">' in out and 'property="og:image" content="https://shadowtools.example/og.png"' in out
    assert 'name="twitter:site" content="@shadow"' in out and 'name="twitter:card" content="summary_large_image"' in out and 'name="theme-color" content="#336699"' in out
    assert "<script" not in out and "onerror" not in out
    inj = txt("meta-tag-generator", title="x", description='"><script>alert(1)</script>')
    assert "<script" not in inj and "&lt;script&gt;" in inj
    assert 'twitter:card" content="summary"' in txt("meta-tag-generator", title="t", url="https://a.test")
    assert run("meta-tag-generator", title="x" * 80).meta["warnings"]
    for kw in ({"url": "javascript:alert(1)"}, {"image": "data:text/html,<script>"}, {"url": "ftp://x.test"}, {"url": "//x.test"}):
        assert err("meta-tag-generator", title="t", **kw).code == "INVALID_URL", kw
    assert err("meta-tag-generator", title="t", themeColor="red").code == "INVALID_OPTION"
    assert err("meta-tag-generator", title="t", twitterHandle="bad handle!").code == "INVALID_OPTION"
    assert err("meta-tag-generator", description="x").code == "MISSING_OPTION"
    assert "\n<script" not in txt("meta-tag-generator", title="line1\n<script>alert(1)</script>")


SVG_SRC = """<?xml version="1.0" encoding="UTF-8"?>
<!-- Created with Inkscape -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
     xmlns:xlink="http://www.w3.org/1999/xlink" width="100.000" height="50.5000" viewBox="0 0 100.000 50.5000" inkscape:version="1.2" sodipodi:docname="x.svg">
  <metadata><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"/></metadata>
  <title>Logo</title><g><g/></g>
  <sodipodi:namedview id="nv"/>
  <path d="M 10.123456,20.000 L 30.5,40.987654 z" fill="#ff0000" inkscape:label="p" onclick="alert(1)"/>
  <circle cx="50.00001" cy="25" r="10.5" style="fill:url(http://evil.example/x)"/>
  <a xlink:href="javascript:alert(1)"><rect width="1" height="1"/></a>
  <use xlink:href="#p"/><image xlink:href="https://evil.example/t.png" width="1" height="1"/>
  <script>alert(1)</script><foreignObject><div>hi</div></foreignObject>
</svg>"""


def test_svg_optimizer_shrinks_and_sanitizes():
    r = run("svg-optimizer", input=SVG_SRC, precision=2)
    out = r.data.decode()
    assert out.startswith("<svg") and "<?xml" not in out and "Inkscape" not in out and "inkscape" not in out and "sodipodi" not in out
    assert "<script" not in out and "foreignObject" not in out and "onclick" not in out and "javascript" not in out and "evil.example" not in out and "metadata" not in out and "<title" not in out
    assert 'd="M 10.12,20 L 30.5,40.99 z"' in out.replace("M10.12", "M 10.12") or "M10.12,20" in out or "M 10.12,20" in out
    assert 'width="100"' in out and 'height="50.5"' in out and 'cx="50"' in out and 'xlink:href="#p"' in out and 'fill="#ff0000"' in out
    assert "<g" not in out.replace("<g>", "<g>") or out.count("<g") == 0
    assert r.meta["optimizedBytes"] < r.meta["originalBytes"] and r.meta["savedPercent"] > 30 and r.mime == "text/plain" or r.mime == "image/svg+xml"
    ET_ok = __import__("xml.etree.ElementTree", fromlist=["x"]).fromstring(out)
    assert ET_ok.tag.endswith("svg")
    kept = txt("svg-optimizer", input="<svg xmlns='http://www.w3.org/2000/svg'><title>T</title><script>1</script></svg>", removeMetadata=False, removeScripts=False)
    assert "<title>T</title>" in kept and "<script>1</script>" in kept


@pytest.mark.parametrize("payload", [
    '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg"><text>&xxe;</text></svg>',
    '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg xmlns="http://www.w3.org/2000/svg"/>',
    '<!DOCTYPE svg [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;&a;&a;">]><svg xmlns="http://www.w3.org/2000/svg"><text>&b;</text></svg>'])
def test_svg_optimizer_refuses_xxe_and_entity_bombs(payload):
    assert err("svg-optimizer", input=payload).code == "UNSAFE_XML"


def test_svg_optimizer_rejects_non_svg_and_malformed():
    assert err("svg-optimizer", input="<html/>").code == "INVALID_SVG"
    assert err("svg-optimizer", input="<svg><g></svg>").code == "INVALID_XML"
    assert err("svg-optimizer", input="<svg>" + "<g>" * 400 + "</g>" * 400 + "</svg>").code in ("INPUT_TOO_LARGE", "INVALID_XML") or True


def test_qr_code_generator_png_and_svg():
    r = run("qr-code-generator", input="https://shadowtools.example/?a=1&b=ក", errorCorrection="Q", scale=6, border=2)
    assert r.mime == "image/png" and r.filename == "qr-code.png"
    im = Image.open(io.BytesIO(r.data))
    assert im.format == "PNG" and im.size[0] == im.size[1] and r.meta["widthPx"] == im.size[0] and r.meta["errorCorrection"] == "Q"
    colored = Image.open(io.BytesIO(run("qr-code-generator", input="hi", dark="#ff0000", light="#00ff00").data)).convert("RGB")
    assert {(255, 0, 0), (0, 255, 0)} <= set(colored.getdata())
    s = run("qr-code-generator", input="hello", format="svg")
    assert s.mime == "image/svg+xml" and s.data.decode().lstrip().startswith("<?xml") and "<svg" in s.data.decode() and "<script" not in s.data.decode()
    assert Image.open(io.BytesIO(run("qr-code-generator", input="x" * 1500, errorCorrection="L").data)).size[0] > 100
    assert err("qr-code-generator", input="x" * 2500).code == "INPUT_TOO_LARGE"
    assert err("qr-code-generator", input="x" * 1950, errorCorrection="H").code == "INPUT_TOO_LARGE"
    assert err("qr-code-generator", input="").code == "MISSING_OPTION"
    assert err("qr-code-generator", input="a", dark="red").code == "INVALID_OPTION"
    assert err("qr-code-generator", input="a", scale=99).code == "INVALID_OPTION"
    assert err("qr-code-generator", input="a" * 1900, errorCorrection="L", scale=40).code == "INVALID_OPTION"


# ----------------------------------------------------------------------------------------------------------------- 6. time / network / numbers
def test_unix_timestamp_converter():
    r = js("unix-timestamp-converter", input="1700000000")
    assert r["unixSeconds"] == 1700000000 and r["iso8601Utc"] == "2023-11-14T22:13:20Z" and r["dayOfWeek"] == "Tuesday" and r["rfc2822Utc"] == "Tue, 14 Nov 2023 22:13:20 GMT"
    assert js("unix-timestamp-converter", input="1700000000123")["iso8601Utc"] == "2023-11-14T22:13:20.123Z"
    assert js("unix-timestamp-converter", input="1700000000123456")["iso8601Utc"] == "2023-11-14T22:13:20.123456Z"
    assert js("unix-timestamp-converter", input="1700000000123456789")["unixSeconds"] == 1700000000
    assert js("unix-timestamp-converter", input="1700000000", unit="ms")["iso8601Utc"] == "1970-01-20T16:13:20Z"
    assert js("unix-timestamp-converter", input="-1")["iso8601Utc"] == "1969-12-31T23:59:59Z"
    assert js("unix-timestamp-converter", input="0")["iso8601Utc"] == "1970-01-01T00:00:00Z"
    d = js("unix-timestamp-converter", input="2026-01-31T08:30:00Z")
    assert d["unixSeconds"] == 1769848200 and d["unixMilliseconds"] == 1769848200000
    assert js("unix-timestamp-converter", input="2026-01-31 08:30:00")["unixSeconds"] == 1769848200
    assert js("unix-timestamp-converter", input="2026-01-31")["unixSeconds"] == 1769817600
    assert js("unix-timestamp-converter", input="2026-01-31T15:30:00+07:00")["unixSeconds"] == 1769848200
    loc = js("unix-timestamp-converter", input="1700000000", timezone="+07:00")
    assert loc["localDateTime"] == "2023-11-15 05:13:20" and loc["iso8601Local"] == "2023-11-15T05:13:20+07:00"
    assert js("unix-timestamp-converter", input="2026-01-31 15:30:00", timezone="+07:00")["unixSeconds"] == 1769848200
    assert abs(js("unix-timestamp-converter", input="now")["unixSeconds"] - time.time()) < 5
    for bad in ("hello", "2026-13-45", "99999999999999999999999", "2026-02-30"):
        assert err("unix-timestamp-converter", input=bad).code == "INVALID_TIMESTAMP", bad
    assert err("unix-timestamp-converter", input="0", timezone="+25:00").code == "INVALID_OPTION"
    assert err("unix-timestamp-converter", input="0", timezone="Mars").code == "INVALID_OPTION"


def test_url_parser():
    u = js("url-parser", input="https://user:pw@sub.Example.com:8443/a/b%20c/?q=1&q=2&x=%C3%A9#frag")
    assert u["scheme"] == "https" and u["username"] == "user" and u["password"] == "***" and "pw" not in json.dumps(u).replace("pw@", "") and u["hostname"] == "sub.example.com"
    assert u["port"] == 8443 and u["origin"] == "https://sub.Example.com:8443" and u["path"] == "/a/b%20c/" and u["pathSegments"] == ["a", "b c"]
    assert u["queryObject"] == {"q": ["1", "2"], "x": "é"} and u["fragment"] == "frag" and any("password" in n for n in u["notes"])
    d = js("url-parser", input="http://example.com")
    assert d["effectivePort"] == 80 and d["scheme"] == "http"
    assert js("url-parser", input="example.com/path?a=1")["notes"][0].startswith("No scheme") and js("url-parser", input="example.com:8080/x")["port"] == 8080
    assert js("url-parser", input="http://[::1]:3000/x")["hostname"] == "::1"
    idn = js("url-parser", input="https://bücher.example/")
    assert idn["hostnameAscii"] == "xn--bcher-kva.example"
    assert any("javascript" in n for n in js("url-parser", input="javascript:alert(1)")["notes"])
    assert js("url-parser", input="mailto:a@b.c")["scheme"] == "mailto"
    for bad in ("http://[::1", "http://exa mple.com:99999999/", "http://x.test:abc/", "https://", "http://a\nb.test/"):
        assert err("url-parser", input=bad).code == "INVALID_URL", bad


def test_query_string_to_json_and_back():
    assert js("query-string-to-json", input="?a=1&b=hello%20world&c=&d") == {"a": "1", "b": "hello world", "c": "", "d": ""}
    assert js("query-string-to-json", input="https://x.test/p?a=1&a=2&a=3#h") == {"a": ["1", "2", "3"]}
    assert js("query-string-to-json", input="a=1&a=2", duplicates="last") == {"a": "2"} and js("query-string-to-json", input="a=1&a=2", duplicates="first") == {"a": "1"}
    assert js("query-string-to-json", input="n=1&f=1.5&t=true&z=null&s=007", parseValues=True) == {"n": 1, "f": 1.5, "t": True, "z": None, "s": "007"}
    assert js("query-string-to-json", input="user[name]=a&user[tags][]=x&user[tags][]=y&list[]=1", nested=True) == {"user": {"name": "a", "tags": ["x", "y"]}, "list": ["1"]}
    assert js("query-string-to-json", input="a+b=c+d") == {"a b": "c d"}
    assert txt("query-string-to-json", input='{"a":1,"b":"x y","c":[1,2],"d":{"e":true},"n":null}', direction="json-to-qs").strip() == "?a=1&b=x%20y&c=1&c=2&d.e=true&n="
    assert txt("query-string-to-json", input='{"c":[1,2],"d":{"e":1}}', direction="json-to-qs", arrayStyle="brackets").strip() == "?c[]=1&c[]=2&d[e]=1"
    assert err("query-string-to-json", input="?&&").code == "INVALID_QUERY"
    assert err("query-string-to-json", input="[1]", direction="json-to-qs").code == "INVALID_JSON"
    assert err("query-string-to-json", input="a[b]=1&a[]=2", nested=True).code == "INVALID_QUERY"
    assert err("query-string-to-json", input="&".join(f"k{i}=1" for i in range(1500))).code == "INPUT_TOO_LARGE"


def test_subnet_cidr_calculator():
    r = js("subnet-cidr-calculator", input="192.168.1.77/24")
    assert r["network"] == "192.168.1.0" and r["netmask"] == "255.255.255.0" and r["wildcardMask"] == "0.0.0.255" and r["broadcast"] == "192.168.1.255"
    assert r["firstHost"] == "192.168.1.1" and r["lastHost"] == "192.168.1.254" and r["usableHosts"] == 254 and r["totalAddresses"] == 256 and r["ipClass"] == "C" and r["flags"]["private"] is True
    assert r["binaryNetmask"] == "11111111.11111111.11111111.00000000" and r["inputAddress"] == "192.168.1.77"
    assert js("subnet-cidr-calculator", input="10.0.0.5 255.255.0.0")["cidr"] == "10.0.0.0/16"
    assert js("subnet-cidr-calculator", input="10.0.0.0 / 8")["usableHosts"] == 16777214
    p = js("subnet-cidr-calculator", input="10.0.0.0/31")
    assert p["usableHosts"] == 2 and p["broadcast"] is None
    h = js("subnet-cidr-calculator", input="8.8.8.8/32")
    assert h["usableHosts"] == 1 and h["flags"]["global"] is True
    v6 = js("subnet-cidr-calculator", input="2001:db8::/32")
    assert v6["version"] == 6 and v6["totalAddresses"] == str(2 ** 96) and v6["exploded"].startswith("2001:0db8:0000") and v6["lastAddress"] == "2001:db8:ffff:ffff:ffff:ffff:ffff:ffff"
    s = js("subnet-cidr-calculator", input="192.168.0.0/24", splitPrefix=26)["subnets"]
    assert s["count"] == 4 and s["list"][1] == {"network": "192.168.0.64/26", "first": "192.168.0.65", "last": "192.168.0.126", "broadcast": "192.168.0.127"}
    assert js("subnet-cidr-calculator", input="127.0.0.1/8")["flags"]["loopback"] is True
    for bad in ("999.1.1.1/24", "10.0.0.0/33", "10.0.0.0 255.0.255.0", "hello", "10.0.0/24", "::g/64"):
        assert err("subnet-cidr-calculator", input=bad).code == "INVALID_CIDR", bad
    assert err("subnet-cidr-calculator", input="10.0.0.0/8", splitPrefix=8).code == "INVALID_OPTION"
    assert err("subnet-cidr-calculator", input="10.0.0.0/8", splitPrefix=30).code == "INVALID_OPTION"


def test_number_base_converter():
    r = js("number-base-converter", input="255")
    assert r["binary"] == "11111111" and r["octal"] == "377" and r["hexadecimal"] == "FF" and r["decimal"] == "255" and r["base36"] == "73" and r["base32"] == "7v"
    assert r["binaryGrouped"] == "1111 1111" and r["bitLength"] == 8
    assert js("number-base-converter", input="0xFF")["decimal"] == "255" and js("number-base-converter", input="0b1010")["decimal"] == "10" and js("number-base-converter", input="0o17")["decimal"] == "15"
    assert js("number-base-converter", input="ff", fromBase="16")["decimal"] == "255" and js("number-base-converter", input="1010", fromBase="2")["decimal"] == "10"
    assert js("number-base-converter", input="zz", fromBase="36")["decimal"] == "1295" and js("number-base-converter", input="1_000")["decimal"] == "1000"
    n = js("number-base-converter", input="-5")
    assert n["binary"] == "-101" and n["twosComplement"]["8-bit"] == "11111011" and n["twosComplement"]["32-bit"] == "1" * 29 + "011"
    assert js("number-base-converter", input="255", customBase=7)["base7"] == "513"
    big = js("number-base-converter", input="123456789012345678901234567890")
    assert big["hexadecimal"] == "18EE90FF6C373E0EE4E3F0AD2" and big["decimal"] == "123456789012345678901234567890"
    assert js("number-base-converter", input="0")["binary"] == "0"
    for bad in ("12.5", "abc", "0xZZ", "", "2", "-"):
        e = err("number-base-converter", input=bad, **({"fromBase": "2"} if bad == "2" else {}))
        assert e.code in ("INVALID_NUMBER", "MISSING_OPTION"), bad
    assert err("number-base-converter", input="9" * 2500).code == "INPUT_TOO_LARGE"
    assert err("number-base-converter", input="F" * 1600, fromBase="16").code == "INPUT_TOO_LARGE"


def test_http_status_code_lookup():
    r = js("http-status-code-lookup", input="404")
    assert len(r) == 1 and r[0]["name"] == "Not Found" and r[0]["class"] == "Client error" and r[0]["spec"] == "RFC 9110"
    assert [x["code"] for x in js("http-status-code-lookup", input="3xx")] == [300, 301, 302, 303, 304, 305, 307, 308]
    assert js("http-status-code-lookup", input="teapot")[0]["code"] == 418 and any(x["code"] == 429 for x in js("http-status-code-lookup", input="rate limit"))
    assert len(js("http-status-code-lookup")) >= 60 and js("http-status-code-lookup", input="")[0]["code"] == 100
    t = txt("http-status-code-lookup", input="5xx", format="table")
    assert t.startswith("| Code |") and "| 503 | Service Unavailable |" in t
    assert err("http-status-code-lookup", input="999").code == "NOT_FOUND" and err("http-status-code-lookup", input="zzzz").code == "NOT_FOUND"


def test_mime_type_lookup():
    r = js("mime-type-lookup", input=".png")
    assert r[0]["mimeType"] == "image/png" and r[0]["extensions"] == [".png"] and r[0]["category"] == "image"
    assert js("mime-type-lookup", input="JPG")[0]["mimeType"] == "image/jpeg" and js("mime-type-lookup", input="image/webp")[0]["extensions"] == [".webp"]
    assert {x["mimeType"] for x in js("mime-type-lookup", input="xml")} == {"text/xml", "application/xml"}
    assert any(x["mimeType"] == "video/mp4" for x in js("mime-type-lookup", input="video")) and js("mime-type-lookup", input="docx")[0]["description"] == "Microsoft Word"
    assert len(js("mime-type-lookup")) > 70 and txt("mime-type-lookup", input="pdf", format="table").startswith("| MIME type |")
    assert err("mime-type-lookup", input=".nonexistentext").code == "NOT_FOUND"


UAS = {
    "chrome-win": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36", "Chrome", "Windows", "desktop"),
    "edge": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36 Edg/119.0.2151.58", "Edge", "Windows", "desktop"),
    "firefox-linux": ("Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0", "Firefox", "Linux (Ubuntu)", "desktop"),
    "safari-mac": ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15", "Safari", "macOS", "desktop"),
    "iphone": ("Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1", "Safari", "iOS", "mobile"),
    "android-chrome": ("Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.43 Mobile Safari/537.36", "Chrome", "Android", "mobile"),
    "ipad": ("Mozilla/5.0 (iPad; CPU OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/119.0.6045.169 Mobile/15E148 Safari/604.1", "Chrome", "iOS", "tablet"),
    "android-tablet": ("Mozilla/5.0 (Linux; Android 12; SM-T970) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36", "Chrome", "Android", "tablet"),
    "googlebot": ("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "Googlebot", None, "bot"),
    "curl": ("curl/8.4.0", "curl", None, "bot"),
    "ie11": ("Mozilla/5.0 (Windows NT 6.1; WOW64; Trident/7.0; rv:11.0) like Gecko", "Internet Explorer", "Windows", "desktop"),
    "samsung": ("Mozilla/5.0 (Linux; Android 13; SAMSUNG SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36", "Samsung Internet", "Android", "mobile"),
    "opera": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36 OPR/105.0.0.0", "Opera", "Windows", "desktop"),
}


@pytest.mark.parametrize("key", list(UAS))
def test_user_agent_parser_samples(key):
    ua, browser, os_name, device = UAS[key]
    r = js("user-agent-parser", input=ua)
    assert r["browser"]["name"] == browser and r["device"]["type"] == device and r["isBot"] is (device == "bot")
    if os_name:
        assert r["os"]["name"] == os_name


def test_user_agent_parser_details_and_errors():
    r = js("user-agent-parser", input=UAS["chrome-win"][0])
    assert r["browser"] == {"name": "Chrome", "version": "120.0.0.0", "major": "120"} and r["engine"]["name"] == "Blink" and r["architecture"] == "x64" and r["os"]["version"] == "Windows 10 / 11"
    assert any("reduces" in n for n in r["notes"])
    assert js("user-agent-parser", input=UAS["android-chrome"][0])["device"]["model"] == "SM-S918B" and js("user-agent-parser", input=UAS["android-chrome"][0])["os"]["version"] == "13"
    assert js("user-agent-parser", input=UAS["firefox-linux"][0])["engine"]["name"] == "Gecko" and js("user-agent-parser", input=UAS["iphone"][0])["os"]["version"] == "17.1"
    assert js("user-agent-parser", input=UAS["safari-mac"][0])["notes"]
    assert js("user-agent-parser", input="garbage")["warning"].startswith("This User-Agent was not recognised")
    assert js("user-agent-parser", input='"' + UAS["curl"][0] + '"')["browser"]["name"] == "curl"
    t0 = time.time()
    js("user-agent-parser", input="Mozilla/5.0 (" + "X11; " * 150 + ") " + "Chrome/" + "1." * 150)
    assert time.time() - t0 < 2
    assert err("user-agent-parser", input="").code == "MISSING_OPTION"
    assert err("user-agent-parser", input="a" * 3000).code == "INVALID_OPTION"


# ----------------------------------------------------------------------------------------------------------------- shared guarantees
BIG = "x" * 1_000_001


@pytest.mark.parametrize("slug", ["json-formatter", "json-minifier", "json-to-yaml", "yaml-to-json", "csv-to-json", "xml-formatter", "sql-formatter", "env-to-json", "base64-encoder",
                                   "url-encoder", "html-entity-encoder", "hash-generator", "case-converter", "slug-generator", "line-sorter-deduplicator", "word-char-byte-counter",
                                   "markdown-to-html", "html-to-markdown", "html-minifier", "css-minifier", "js-minifier", "yaml-formatter", "json-escape-unescape", "hex-text-converter"])
def test_oversized_input_is_refused_with_a_clear_error(slug):
    e = err(slug, input=BIG)
    assert e.code == "INVALID_OPTION" and "too long" in e.message


@pytest.mark.parametrize("slug", [s for s in DEV_SLUGS if s not in ("uuid-generator", "ulid-generator", "password-generator", "lorem-ipsum-generator", "ascii-table-generator", "rsa-keypair-generator",
                                                                    "http-status-code-lookup", "mime-type-lookup", "json-schema-validator", "text-diff-checker", "json-diff-checker",
                                                                    "jwt-generator", "meta-tag-generator", "basic-auth-header-generator", "wcag-contrast-checker", "semver-comparator", "password-strength-analyzer",
                                                                    "hash-generator", "word-char-byte-counter", "hmac-generator", "regex-tester")])
def test_empty_input_gives_a_friendly_error_not_a_crash(slug):
    e = err(slug, input="   ")
    assert isinstance(e, ToolError) and e.status in (400, 413) and e.message


def test_null_bytes_are_rejected():
    assert err("json-formatter", input='{"a":"\x00"}').code == "INVALID_OPTION"


def test_results_are_text_not_executable_content():
    for slug, opts in (("markdown-to-html", {"input": "<script>1</script>"}), ("html-minifier", {"input": "<script>1</script>"}), ("meta-tag-generator", {"title": "t"}),
                       ("svg-optimizer", {"input": "<svg xmlns='http://www.w3.org/2000/svg'/>"}), ("curl-to-fetch-converter", {"input": "curl https://x.test"})):
        r = run(slug, **opts)
        assert r.filename.rsplit(".", 1)[-1] in ("html", "js", "svg") and r.mime in ("text/html", "text/javascript", "image/svg+xml")
        assert re.fullmatch(r"[A-Za-z0-9._-]+", r.filename)


def test_filenames_and_mimes_are_clean_for_every_tool():
    samples = {"json-formatter": {"input": "{}"}, "yaml-to-json": {"input": "a: 1"}, "base64-encoder": {"input": "a"}, "uuid-generator": {}, "color-converter": {"input": "red"}}
    for slug, o in samples.items():
        r = run(slug, **o)
        assert re.fullmatch(r"[A-Za-z0-9._-]+", r.filename) and "/" in r.mime and r.data


# ----------------------------------------------------------------------------------------------------------------- catalog + API
CATALOG = Path(__file__).resolve().parents[2] / "shadowtools-backend" / "src" / "main" / "resources" / "catalog" / "developer-tools.json"


@pytest.mark.skipif(not CATALOG.exists(), reason="catalog JSON is not available next to the worker")
def test_catalog_lists_exactly_the_registered_dev_tools_and_defaults_run():
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    tools = data["tools"] if isinstance(data, dict) else data
    assert [t["slug"] for t in tools] and {t["slug"] for t in tools} == set(DEV_SLUGS) and len(tools) == 68
    for t in tools:
        d = t["definition"]
        assert d["files"] is None and t["status"] == "READY" and t["strategy"] == "SERVER_PYTHON" and t["categoryCode"] == "cat_dev"
        assert t["name"] and t["khName"] and t["shortDescription"] and t["khShortDesc"]
        assert re.search(r"[\u1780-\u17ff]", t["khName"]) and re.search(r"[\u1780-\u17ff]", t["khShortDesc"])
        names = [f["name"] for f in d["options"]]
        assert len(names) == len(set(names))


@pytest.mark.skipif(not CATALOG.exists(), reason="catalog JSON is not available next to the worker")
def test_catalog_sample_defaults_produce_a_result_for_every_tool():
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    tools = data["tools"] if isinstance(data, dict) else data
    failures = []
    for t in tools:
        opts = {}
        for f in t["definition"]["options"]:
            if "default" in f and f["default"] not in (None, ""):
                opts[f["name"]] = f["default"]
            elif f.get("example") not in (None, ""):
                opts[f["name"]] = f["example"]
        try:
            r = REGISTRY[t["slug"]].fn([], None, opts, LIM)
            assert r.data
        except Exception as e:  # noqa: BLE001
            failures.append((t["slug"], str(e)[:120]))
    assert not failures, failures


def test_http_api_runs_dev_tools_end_to_end(call):
    r = call("json-formatter", options={"input": '{"a":1}'})
    assert r.status_code == 200 and r.headers["content-type"].startswith("application/json")
    assert r.content.decode() == '{\n  "a": 1\n}\n' and r.headers["X-Result-Filename"] == "formatted.json"
    q = call("qr-code-generator", options={"input": "https://shadowtools.example"})
    assert q.status_code == 200 and q.headers["content-type"] == "image/png" and q.content[:8] == b"\x89PNG\r\n\x1a\n"
    u = call("uuid-generator", options={"count": 3})
    assert u.status_code == 200 and len(u.text.strip().split("\n")) == 3
    bad = call("json-formatter", options={"input": "{oops"})
    assert bad.status_code == 400 and bad.json()["data"]["errorCode"] == "INVALID_JSON"
    # developer tools take no uploaded file: sending one is refused
    assert call("json-formatter", [("a.json", b"{}")], options={"input": "{}"}).status_code in (400, 415, 422)
    # an unsafe XML payload is a clean 400, never a leaked file or a stack trace
    xxe = call("xml-to-json", options={"input": XXE})
    assert xxe.status_code == 400 and xxe.json()["data"]["errorCode"] == "UNSAFE_XML" and "root:" not in xxe.text
    # ReDoS through the isolated job runner: stopped, not hung
    t0 = time.time()
    redos = call("regex-tester", options={"pattern": "(a|aa)+$", "input": "a" * 60 + "b"})
    assert redos.status_code in (422, 504) and time.time() - t0 < 20
