"""Shared helpers for the Developer Tools engines (dev_data / dev_encoding / dev_security / dev_text / dev_web / dev_net).

Rules every developer engine follows:
* every tool is local and deterministic: no network, no AI, no shell, no eval/exec of user text;
* the text comes in as the `input` option (or a few named options) and is bounded by MAX_INPUT_CHARS;
* results are plain text (text/plain, application/json, application/xml, text/html, ...) or one small image (QR code);
  the browser shows them as TEXT and never renders HTML/SVG results into the page;
* parser failures become short ToolErrors ("Line 3, column 8: ...") - never a stack trace or a path;
* XML always goes through defusedxml, YAML through safe_load - see load_json / load_yaml / parse_xml below."""
from __future__ import annotations

import functools
import json
import re
from dataclasses import dataclass, field
from typing import Any, Callable

from ..errors import ToolError
from ..options import Opts
from ..runner import Result
from ..validation import Limits

MAX_INPUT_CHARS = 1_000_000          # one pasted document
MAX_SMALL_CHARS = 20_000             # one-line style inputs (URL, token, command, colour, ...)
MAX_NODES = 200_000                  # parsed-structure size guard (YAML alias bombs, huge JSON)
MAX_DEPTH = 200

MIMES = {
    "json": "application/json", "txt": "text/plain", "xml": "application/xml", "yaml": "application/yaml", "toml": "application/toml",
    "csv": "text/csv", "html": "text/html", "md": "text/markdown", "css": "text/css", "js": "text/javascript", "ts": "text/plain",
    "sql": "text/plain", "svg": "image/svg+xml", "png": "image/png", "diff": "text/plain", "pem": "application/x-pem-file",
    "env": "text/plain", "sh": "text/plain",
}


@dataclass
class R:
    """What a developer tool returns: text (or bytes for the QR PNG), a file name and optional small metadata."""
    text: str | bytes
    filename: str = "result.txt"
    meta: dict = field(default_factory=dict)
    mime: str | None = None


def mime_for(filename: str) -> str:
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "txt"
    return MIMES.get(ext, "text/plain")


def devtool(fn: Callable[[Opts], R]):
    """Adapt `fn(opts) -> R` to the worker's `(files, extra, options, limits) -> Result` contract."""
    @functools.wraps(fn)
    def run(files, extra, options, limits: Limits) -> Result:
        o = Opts(options)
        r = fn(o)
        data = r.text if isinstance(r.text, bytes) else r.text.encode("utf-8")
        if len(data) > min(limits.max_output_bytes, 20 * 1024 * 1024):
            raise ToolError("RESULT_TOO_LARGE", "The result is larger than allowed. Try a smaller input.", 413)
        return Result(data, r.filename, r.mime or mime_for(r.filename), r.meta)
    return run


# ----------------------------------------------------------------------------------------------------------------- input
def text_in(o: Opts, name: str = "input", *, required: bool = True, max_len: int = MAX_INPUT_CHARS, label: str | None = None) -> str:
    v = o.str(name, None, required=False, max_len=max_len)
    if v is None or (required and not v.strip()):
        if required:
            raise ToolError("MISSING_OPTION", f"Paste {label or 'some text'} first.")
        return ""
    if "\x00" in v:
        raise ToolError("INVALID_OPTION", "The text contains a null character, which is not valid here.")
    return v


def choice(o: Opts, name: str, choices: tuple[str, ...], default: str) -> str:
    return o.str(name, default, choices=choices) or default


# ----------------------------------------------------------------------------------------------------------------- JSON
def _no_constant(name: str):
    raise ValueError(f"'{name}' is not valid JSON")


def load_json(text: str, what: str = "JSON") -> Any:
    try:
        value = json.loads(text, parse_constant=_no_constant)
    except json.JSONDecodeError as e:
        raise ToolError("INVALID_JSON", f"Invalid {what}: {e.msg} (line {e.lineno}, column {e.colno}).") from None
    except RecursionError:
        raise ToolError("INVALID_JSON", f"The {what} is nested too deeply.") from None
    except ValueError as e:
        raise ToolError("INVALID_JSON", f"Invalid {what}: {e}.") from None
    check_size(value)
    return value


def dump_json(value: Any, indent: int | str | None = 2, sort_keys: bool = False, ensure_ascii: bool = False) -> str:
    try:
        if indent is None:
            return json.dumps(value, ensure_ascii=ensure_ascii, sort_keys=sort_keys, separators=(",", ":"), default=_json_default, allow_nan=False)
        return json.dumps(value, ensure_ascii=ensure_ascii, sort_keys=sort_keys, indent=indent, default=_json_default, allow_nan=False)
    except RecursionError:
        raise ToolError("INVALID_JSON", "The data is nested too deeply.") from None
    except (TypeError, ValueError) as e:
        raise ToolError("INVALID_JSON", f"This data cannot be written as JSON: {e}.") from None


def _json_default(o: Any):
    import datetime as _dt
    if isinstance(o, (_dt.datetime, _dt.date, _dt.time)):
        return o.isoformat()
    if isinstance(o, (set, frozenset)):
        return sorted(o, key=repr)
    if isinstance(o, bytes):
        import base64
        return base64.b64encode(o).decode("ascii")
    return str(o)


def indent_option(o: Opts, name: str = "indent", default: str = "2") -> int | str:
    v = choice(o, name, ("2", "4", "8", "tab"), default)
    return "\t" if v == "tab" else int(v)


def check_size(value: Any, limit: int = MAX_NODES) -> int:
    """Count nodes WITH repeats (so a YAML alias bomb is caught before it is expanded) and refuse absurd depth."""
    count = 0
    stack: list[tuple[Any, int]] = [(value, 0)]
    while stack:
        v, d = stack.pop()
        count += 1
        if count > limit:
            raise ToolError("INPUT_TOO_LARGE", "This document expands to too many values to process safely.", 413)
        if d > MAX_DEPTH:
            raise ToolError("INPUT_TOO_LARGE", "The data is nested too deeply.", 413)
        if isinstance(v, dict):
            stack.extend((x, d + 1) for x in v.values())
        elif isinstance(v, (list, tuple)):
            stack.extend((x, d + 1) for x in v)
    return count


# ----------------------------------------------------------------------------------------------------------------- YAML
def load_yaml_all(text: str) -> list[Any]:
    """yaml.safe_load_all ONLY: never yaml.load, so python/object tags can not construct arbitrary objects."""
    import yaml
    try:
        docs = list(yaml.safe_load_all(text))
    except yaml.YAMLError as e:
        mark = getattr(e, "problem_mark", None)
        where = f" (line {mark.line + 1}, column {mark.column + 1})" if mark is not None else ""
        problem = getattr(e, "problem", None) or "invalid YAML"
        raise ToolError("INVALID_YAML", f"Invalid YAML: {problem}{where}.") from None
    except RecursionError:
        raise ToolError("INVALID_YAML", "The YAML is nested too deeply.") from None
    for d in docs:
        check_size(d)
    return docs


class _SafeYamlDumper:  # created lazily so importing this module stays cheap
    cls = None


def dump_yaml(value: Any, indent: int = 2, sort_keys: bool = False) -> str:
    import yaml
    if _SafeYamlDumper.cls is None:
        class D(yaml.SafeDumper):
            def ignore_aliases(self, data):  # never emit &id001 / *id001 anchors
                return True
        _SafeYamlDumper.cls = D
    try:
        return yaml.dump(value, Dumper=_SafeYamlDumper.cls, sort_keys=sort_keys, allow_unicode=True, default_flow_style=False, indent=indent, width=100)
    except yaml.YAMLError as e:
        raise ToolError("INVALID_YAML", f"This data cannot be written as YAML: {e}.") from None


# ----------------------------------------------------------------------------------------------------------------- XML
def parse_xml(text: str):
    """defusedxml ONLY: a DOCTYPE, an ENTITY declaration or any external reference is refused (XXE / billion laughs)."""
    from defusedxml import DefusedXmlException
    from defusedxml.ElementTree import ParseError, fromstring
    if "<!DOCTYPE" in text.upper() or "<!ENTITY" in text.upper():
        raise ToolError("UNSAFE_XML", "DOCTYPE and ENTITY declarations are not allowed (they can be used for XXE attacks). Remove them and try again.")
    try:
        return fromstring(text.encode("utf-8") if text.lstrip().startswith("<?xml") else text, forbid_dtd=True, forbid_entities=True, forbid_external=True)
    except DefusedXmlException:
        raise ToolError("UNSAFE_XML", "DOCTYPE, ENTITY and external references are not allowed in XML here.") from None
    except ParseError as e:
        line, col = getattr(e, "position", (0, 0))
        raise ToolError("INVALID_XML", f"Invalid XML: {_xml_msg(e)} (line {line}, column {col + 1}).") from None
    except (ValueError, RecursionError):
        raise ToolError("INVALID_XML", "Invalid XML.") from None


def _xml_msg(e: Exception) -> str:
    m = str(e)
    return re.sub(r":? ?line \d+, column \d+$", "", m).strip() or "not well-formed"


# ----------------------------------------------------------------------------------------------------------------- misc
def lines_of(text: str) -> list[str]:
    return text.replace("\r\n", "\n").replace("\r", "\n").split("\n")


def pretty_json_report(obj: Any) -> str:
    return dump_json(obj, 2)


_NESTED_QUANT = re.compile(r"\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)\s*(?:[+*]|\{\d+,)")


def redos_suspicious(pattern: str) -> bool:
    """Cheap, linear-time heuristic for the classic catastrophic shape: a quantified group that itself contains a quantifier, e.g. (a+)+ or (\\w*)*."""
    return bool(_NESTED_QUANT.search(pattern))
