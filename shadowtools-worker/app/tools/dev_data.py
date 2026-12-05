"""Developer Tools - group 1: JSON / YAML / XML / TOML / CSV / SQL / .env data formats (16 tools)."""
from __future__ import annotations

import csv
import io
import re
from typing import Any
from xml.sax.saxutils import escape as xml_escape, quoteattr

from ..errors import ToolError
from ..options import Opts
from .dev_common import (R, MAX_SMALL_CHARS, check_size, choice, devtool, dump_json, dump_yaml, indent_option, lines_of, load_json,
                         load_yaml_all, parse_xml, redos_suspicious, text_in)

_DELIMS = {"comma": ",", "semicolon": ";", "tab": "\t", "pipe": "|"}


# ----------------------------------------------------------------------------------------------------------------- JSON
@devtool
def json_formatter(o: Opts) -> R:
    value = load_json(text_in(o, label="some JSON"))
    out = dump_json(value, indent_option(o), o.bool("sortKeys", False))
    return R(out + "\n", "formatted.json", {"keys": _count_keys(value)})


@devtool
def json_minifier(o: Opts) -> R:
    text = text_in(o, label="some JSON")
    value = load_json(text)
    out = dump_json(value, None, o.bool("sortKeys", False))
    return R(out, "minified.json", {"originalBytes": len(text.encode()), "minifiedBytes": len(out.encode())})


def _count_keys(v: Any) -> int:
    n, stack = 0, [v]
    while stack:
        x = stack.pop()
        if isinstance(x, dict):
            n += len(x)
            stack.extend(x.values())
        elif isinstance(x, list):
            stack.extend(x)
    return n


def _check_schema_safe(schema: Any) -> None:
    """The schema is user input: no remote $ref (that would be a network call) and no catastrophic regular expressions."""
    stack = [schema]
    while stack:
        x = stack.pop()
        if isinstance(x, dict):
            for k, v in x.items():
                if k in ("$ref", "$dynamicRef", "$recursiveRef") and isinstance(v, str) and not v.startswith("#"):
                    raise ToolError("UNSAFE_SCHEMA", f"External references are not allowed ($ref \"{v[:60]}\"). Use local references that start with #.")
                if k == "pattern" and isinstance(v, str) and (len(v) > 500 or redos_suspicious(v)):
                    raise ToolError("UNSAFE_SCHEMA", "A 'pattern' in the schema is too long or too complex to run safely.")
                if k == "patternProperties" and isinstance(v, dict) and any(len(p) > 500 or redos_suspicious(p) for p in v):
                    raise ToolError("UNSAFE_SCHEMA", "A 'patternProperties' expression is too long or too complex to run safely.")
                stack.append(v)
        elif isinstance(x, list):
            stack.extend(x)


@devtool
def json_schema_validator(o: Opts) -> R:
    import jsonschema
    doc = load_json(text_in(o, "input", label="the JSON document to check"), "JSON document")
    schema = load_json(text_in(o, "schema", label="a JSON Schema"), "JSON Schema")
    if not isinstance(schema, (dict, bool)):
        raise ToolError("INVALID_SCHEMA", "A JSON Schema must be an object (or true / false).")
    _check_schema_safe(schema)
    cls = jsonschema.validators.validator_for(schema, default=jsonschema.Draft202012Validator)
    try:
        cls.check_schema(schema)
    except jsonschema.SchemaError as e:
        raise ToolError("INVALID_SCHEMA", f"The schema itself is not valid: {e.message[:300]}") from None
    errors = []
    try:
        found = sorted(cls(schema).iter_errors(doc), key=lambda e: [str(p) for p in e.absolute_path])
    except jsonschema.exceptions.RefResolutionError:
        raise ToolError("UNSAFE_SCHEMA", "The schema uses a reference that cannot be resolved locally.") from None
    except Exception as e:  # referencing.exceptions.Unresolvable and friends
        if type(e).__name__ in ("Unresolvable", "PointerToNowhere", "NoSuchResource"):
            raise ToolError("UNSAFE_SCHEMA", "The schema uses a reference that cannot be resolved locally.") from None
        raise ToolError("INVALID_SCHEMA", "The schema could not be applied to this document.") from None
    for e in found[:100]:
        errors.append({"path": "/" + "/".join(str(p) for p in e.absolute_path), "keyword": e.validator, "message": e.message[:300]})
    report = {"valid": not found, "draft": cls.__name__.replace("Validator", ""), "errorCount": len(found), "errors": errors}
    if len(found) > 100:
        report["note"] = "Only the first 100 errors are listed."
    return R(dump_json(report) + "\n", "validation-report.json", {"valid": not found, "errors": len(found)})


# ----------------------------------------------------------------------------------------------------------------- YAML
@devtool
def json_to_yaml(o: Opts) -> R:
    value = load_json(text_in(o, label="some JSON"))
    return R(dump_yaml(value, int(choice(o, "indent", ("2", "4"), "2")), o.bool("sortKeys", False)), "converted.yaml")


@devtool
def yaml_to_json(o: Opts) -> R:
    docs = load_yaml_all(text_in(o, label="some YAML"))
    if not docs:
        raise ToolError("INVALID_YAML", "The YAML has no content.")
    value: Any = docs[0] if len(docs) == 1 else docs
    return R(dump_json(value, indent_option(o), o.bool("sortKeys", False)) + "\n", "converted.json", {"documents": len(docs)})


@devtool
def yaml_formatter(o: Opts) -> R:
    docs = load_yaml_all(text_in(o, label="some YAML"))
    if not docs:
        raise ToolError("INVALID_YAML", "The YAML has no content.")
    ind, srt = int(choice(o, "indent", ("2", "4"), "2")), o.bool("sortKeys", False)
    out = "---\n".join(dump_yaml(d, ind, srt) for d in docs) if len(docs) > 1 else dump_yaml(docs[0], ind, srt)
    return R(out, "formatted.yaml", {"documents": len(docs)})


# ----------------------------------------------------------------------------------------------------------------- CSV
def _flatten(prefix: str, v: Any, out: dict, sep: str = ".", depth: int = 0) -> None:
    if isinstance(v, dict) and v and depth < 20:
        for k, x in v.items():
            _flatten(f"{prefix}{sep}{k}" if prefix else str(k), x, out, sep, depth + 1)
    else:
        out[prefix] = v


def _cell(v: Any, guard: bool) -> str:
    if v is None:
        s = ""
    elif isinstance(v, bool):
        s = "true" if v else "false"
    elif isinstance(v, (dict, list)):
        s = dump_json(v, None)
    else:
        s = str(v)
    if guard and s[:1] in ("=", "+", "-", "@", "\t", "\r"):
        s = "'" + s
    return s


@devtool
def json_to_csv(o: Opts) -> R:
    data = load_json(text_in(o, label="a JSON array"))
    delim = _DELIMS[choice(o, "delimiter", tuple(_DELIMS), "comma")]
    guard, flat = o.bool("escapeFormulas", False), o.bool("flatten", True)
    if isinstance(data, dict):
        data = [data]
    if not isinstance(data, list) or not data:
        raise ToolError("INVALID_JSON", "CSV needs a JSON array (a list of objects or a list of lists).")
    buf = io.StringIO()
    w = csv.writer(buf, delimiter=delim, lineterminator="\n")
    if all(isinstance(r, list) for r in data):
        for r in data:
            w.writerow([_cell(c, guard) for c in r])
        return R(buf.getvalue(), "converted.csv", {"rows": len(data)})
    rows: list[dict] = []
    for r in data:
        if isinstance(r, dict):
            d: dict = {}
            if flat:
                _flatten("", r, d)
            else:
                d = dict(r)
            rows.append(d)
        elif isinstance(r, list):
            raise ToolError("INVALID_JSON", "Mixed lists and objects cannot be turned into one CSV table.")
        else:
            rows.append({"value": r})
    cols: list[str] = []
    seen = set()
    for r in rows:
        for k in r:
            if k not in seen:
                seen.add(k)
                cols.append(k)
    if len(cols) > 5000:
        raise ToolError("INPUT_TOO_LARGE", "Too many different columns.", 413)
    w.writerow([_cell(c, guard) for c in cols])
    for r in rows:
        w.writerow([_cell(r.get(c), guard) for c in cols])
    return R(buf.getvalue(), "converted.csv", {"rows": len(rows), "columns": len(cols)})


def _infer(s: str) -> Any:
    t = s.strip()
    if t == "":
        return s
    if t in ("true", "false"):
        return t == "true"
    if t == "null":
        return None
    if re.fullmatch(r"-?(0|[1-9]\d{0,17})", t):
        return int(t)
    if re.fullmatch(r"-?(0|[1-9]\d{0,17})\.\d{1,17}([eE][+-]?\d{1,3})?", t):
        return float(t)
    return s


@devtool
def csv_to_json(o: Opts) -> R:
    text = text_in(o, label="some CSV")
    choice_d = choice(o, "delimiter", ("auto", *_DELIMS), "auto")
    if choice_d == "auto":
        head = "\n".join(lines_of(text)[:10])
        try:
            delim = csv.Sniffer().sniff(head, delimiters=",;\t|").delimiter
        except csv.Error:
            delim = ","
    else:
        delim = _DELIMS[choice_d]
    csv.field_size_limit(1_000_000)
    try:
        rows = list(csv.reader(io.StringIO(text, newline=""), delimiter=delim, strict=False))
    except csv.Error as e:
        raise ToolError("INVALID_CSV", f"Invalid CSV: {e}.") from None
    rows = [r for r in rows if r and any(c.strip() for c in r)]
    if not rows:
        raise ToolError("INVALID_CSV", "The CSV has no rows.")
    types = o.bool("inferTypes", False)
    conv = (lambda c: _infer(c)) if types else (lambda c: c)
    if not o.bool("header", True):
        return R(dump_json([[conv(c) for c in r] for r in rows], indent_option(o)) + "\n", "converted.json", {"rows": len(rows)})
    names: list[str] = []
    for i, h in enumerate(rows[0], 1):
        h = h.strip() or f"column_{i}"
        base, n = h, 2
        while h in names:
            h, n = f"{base}_{n}", n + 1
        names.append(h)
    out = []
    for r in rows[1:]:
        rec = {names[i]: conv(r[i]) if i < len(r) else conv("") for i in range(len(names))}
        for j in range(len(names), len(r)):
            rec[f"column_{j + 1}"] = conv(r[j])
        out.append(rec)
    return R(dump_json(out, indent_option(o)) + "\n", "converted.json", {"rows": len(out), "columns": len(names)})


# ----------------------------------------------------------------------------------------------------------------- XML
_XML_BAD = re.compile("[^\x09\x0a\x0d\x20-퟿-�\U00010000-\U0010ffff]")
_NAME_BAD = re.compile(r"[^A-Za-z0-9_.\-·À-˿Ͱ-῿]")


def _xml_name(k: Any) -> str:
    s = _NAME_BAD.sub("_", str(k)) or "_"
    if not (s[0].isalpha() or s[0] == "_"):
        s = "_" + s
    if s.lower().startswith("xml"):
        s = "_" + s
    return s[:200]


def _xml_text(v: Any) -> str:
    if v is None:
        return ""
    if isinstance(v, bool):
        return "true" if v else "false"
    return xml_escape(_XML_BAD.sub("", str(v)))


def _to_xml(name: str, v: Any, item: str, step: str, level: int, out: list[str], depth: int = 0) -> None:
    if depth > 100:
        raise ToolError("INPUT_TOO_LARGE", "The data is nested too deeply.", 413)
    pad = step * level
    tag = _xml_name(name)
    if isinstance(v, list):
        if not v:
            out.append(f"{pad}<{tag}/>")
            return
        for x in v:
            _to_xml(name, x, item, step, level, out, depth + 1)
        return
    if isinstance(v, dict):
        attrs = "".join(f" {_xml_name(k[1:])}={quoteattr(_xml_text(x))}" for k, x in v.items() if k.startswith("@") and not isinstance(x, (dict, list)) and len(k) > 1)
        text = v.get("#text")
        kids = [(k, x) for k, x in v.items() if not k.startswith("@") and k != "#text"]
        if not kids:
            out.append(f"{pad}<{tag}{attrs}>{_xml_text(text)}</{tag}>" if text is not None else f"{pad}<{tag}{attrs}/>")
            return
        out.append(f"{pad}<{tag}{attrs}>")
        if text is not None:
            out.append(f"{pad}{step}{_xml_text(text)}")
        for k, x in kids:
            if isinstance(x, list) and x and all(isinstance(i, list) for i in x):
                for i in x:
                    out.append(f"{pad}{step}<{_xml_name(k)}>")
                    _to_xml(item, i, item, step, level + 2, out, depth + 1)
                    out.append(f"{pad}{step}</{_xml_name(k)}>")
            else:
                _to_xml(k, x, item, step, level + 1, out, depth + 1)
        out.append(f"{pad}</{tag}>")
        return
    out.append(f"{pad}<{tag}>{_xml_text(v)}</{tag}>" if v is not None and _xml_text(v) != "" else f"{pad}<{tag}/>")


@devtool
def json_to_xml(o: Opts) -> R:
    value = load_json(text_in(o, label="some JSON"))
    root = _xml_name(o.str("rootName", "root", max_len=100) or "root")
    item = _xml_name(o.str("itemName", "item", max_len=100) or "item")
    step = {"2": "  ", "4": "    ", "tab": "\t"}[choice(o, "indent", ("2", "4", "tab"), "2")]
    out: list[str] = []
    if isinstance(value, list):
        out.append(f"<{root}>")
        for x in value:
            _to_xml(item, x, item, step, 1, out)
        out.append(f"</{root}>")
    elif isinstance(value, dict) and len(value) == 1 and not next(iter(value)).startswith(("@", "#")) and o.bool("useSingleKeyAsRoot", False):
        k, x = next(iter(value.items()))
        _to_xml(k, x, item, step, 0, out)
    else:
        _to_xml(root, value, item, step, 0, out)
    body = "\n".join(out) + "\n"
    if o.bool("declaration", True):
        body = '<?xml version="1.0" encoding="UTF-8"?>\n' + body
    return R(body, "converted.xml")


def _local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1] if isinstance(tag, str) else str(tag)


def _xml_value(s: str, parse: bool) -> Any:
    return _infer(s) if parse else s


def _from_xml(el, attrs: bool, parse: bool, depth: int = 0) -> Any:
    if depth > 100:
        raise ToolError("INPUT_TOO_LARGE", "The XML is nested too deeply.", 413)
    kids = list(el)
    text = (el.text or "").strip()
    tail_text = "".join((k.tail or "").strip() for k in kids)
    node: dict[str, Any] = {}
    if attrs:
        for k, v in el.attrib.items():
            node["@" + _local(k)] = _xml_value(v, parse)
    for k in kids:
        if not isinstance(k.tag, str):
            continue
        name = _local(k.tag)
        val = _from_xml(k, attrs, parse, depth + 1)
        if name in node:
            if not isinstance(node[name], list) or node.get("__list__" + name) is None:
                node[name] = [node[name]]
                node["__list__" + name] = True
            node[name].append(val)
        else:
            node[name] = val
    for k in [k for k in node if k.startswith("__list__")]:
        del node[k]
    if not node:
        return _xml_value(text, parse) if text else None
    if text or tail_text:
        node["#text"] = _xml_value((text + " " + tail_text).strip(), parse)
    return node


@devtool
def xml_to_json(o: Opts) -> R:
    root = parse_xml(text_in(o, label="some XML"))
    value = {_local(root.tag): _from_xml(root, o.bool("keepAttributes", True), o.bool("parseValues", False))}
    check_size(value)
    return R(dump_json(value, indent_option(o)) + "\n", "converted.json")


@devtool
def xml_formatter(o: Opts) -> R:
    from defusedxml.minidom import parseString
    text = text_in(o, label="some XML")
    parse_xml(text)  # friendly, early errors (DOCTYPE / ENTITY / not well-formed)
    try:
        dom = parseString(text.encode("utf-8"), forbid_dtd=True, forbid_entities=True, forbid_external=True)
    except Exception:
        raise ToolError("INVALID_XML", "Invalid XML.") from None
    _strip_ws(dom)
    declared = text.lstrip().startswith("<?xml")
    if choice(o, "mode", ("pretty", "minify"), "pretty") == "minify":
        body = dom.documentElement.toxml()
    else:
        step = {"2": "  ", "4": "    ", "tab": "\t"}[choice(o, "indent", ("2", "4", "tab"), "2")]
        pretty = dom.toprettyxml(indent=step)
        body = pretty.split("\n", 1)[1] if pretty.startswith("<?xml") else pretty
        body = "\n".join(line for line in body.split("\n") if line.strip())
    if declared and o.bool("declaration", True):
        body = '<?xml version="1.0" encoding="UTF-8"?>\n' + body
    return R(body.rstrip() + "\n", "formatted.xml")


def _strip_ws(node) -> None:
    for c in list(node.childNodes):
        if c.nodeType == c.TEXT_NODE and not c.data.strip():
            node.removeChild(c)
        elif c.nodeType == c.TEXT_NODE:
            c.data = c.data.strip() if len(node.childNodes) > 1 else c.data.strip()
        else:
            _strip_ws(c)


# ----------------------------------------------------------------------------------------------------------------- TOML
@devtool
def json_to_toml(o: Opts) -> R:
    import tomli_w
    value = load_json(text_in(o, label="a JSON object"))
    if not isinstance(value, dict):
        raise ToolError("INVALID_JSON", "TOML needs a JSON object at the top level ({ ... }).")
    if o.bool("skipNulls", True):
        value = _drop_nulls(value)
    try:
        out = tomli_w.dumps(value)
    except (TypeError, ValueError) as e:
        raise ToolError("INVALID_TOML", f"This data cannot be written as TOML: {str(e)[:200]}. TOML has no null value - turn on 'Skip null values'.") from None
    return R(out, "converted.toml")


def _drop_nulls(v: Any) -> Any:
    if isinstance(v, dict):
        return {k: _drop_nulls(x) for k, x in v.items() if x is not None}
    if isinstance(v, list):
        return [_drop_nulls(x) for x in v if x is not None]
    return v


@devtool
def toml_to_json(o: Opts) -> R:
    import tomllib
    text = text_in(o, label="some TOML")
    try:
        value = tomllib.loads(text)
    except tomllib.TOMLDecodeError as e:
        raise ToolError("INVALID_TOML", f"Invalid TOML: {str(e)[:200]}.") from None
    except RecursionError:
        raise ToolError("INVALID_TOML", "The TOML is nested too deeply.") from None
    check_size(value)
    return R(dump_json(value, indent_option(o), o.bool("sortKeys", False)) + "\n", "converted.json")


# ----------------------------------------------------------------------------------------------------------------- TypeScript
_IDENT = re.compile(r"^[A-Za-z_$][A-Za-z0-9_$]*$")
_TS_RESERVED = {"break", "case", "catch", "class", "const", "continue", "debugger", "default", "delete", "do", "else", "enum", "export", "extends", "false",
                "finally", "for", "function", "if", "import", "in", "instanceof", "new", "null", "return", "super", "switch", "this", "throw", "true", "try",
                "typeof", "var", "void", "while", "with"}


def _pascal(s: str) -> str:
    parts = re.findall(r"[A-Za-z0-9]+", s)
    name = "".join(p[:1].upper() + p[1:] for p in parts) or "Item"
    return ("T" + name) if name[0].isdigit() else name


def _singular(s: str) -> str:
    if len(s) > 3 and s.endswith("ies"):
        return s[:-3] + "y"
    if len(s) > 3 and s.endswith("s") and not s.endswith("ss"):
        return s[:-1]
    return s


class _TsBuilder:
    def __init__(self, style: str, readonly: bool, export: bool):
        self.style, self.readonly, self.export = style, readonly, export
        self.decls: list[tuple[str, str]] = []
        self.names: set[str] = set()

    def unique(self, base: str) -> str:
        n, name = 2, base
        while name in self.names:
            name, n = f"{base}{n}", n + 1
        self.names.add(name)
        return name

    def union(self, values: list[Any], name: str, depth: int = 0) -> str:
        if depth > 60:
            return "unknown"
        kinds: list[str] = []
        objs = [v for v in values if isinstance(v, dict)]
        arrs = [v for v in values if isinstance(v, list)]
        if any(isinstance(v, str) for v in values):
            kinds.append("string")
        if any(isinstance(v, (int, float)) and not isinstance(v, bool) for v in values):
            kinds.append("number")
        if any(isinstance(v, bool) for v in values):
            kinds.append("boolean")
        if arrs:
            items = [i for a in arrs for i in a]
            if items:
                el = self.union(items, _singular(name), depth + 1)
                kinds.append(f"({el})[]" if " | " in el else f"{el}[]")
            else:
                kinds.append("unknown[]")
        if objs:
            kinds.append(self.interface(objs, name, depth + 1))
        if any(v is None for v in values):
            kinds.append("null")
        return " | ".join(kinds) if kinds else "unknown"

    def interface(self, objs: list[dict], name: str, depth: int) -> str:
        iname = self.unique(_pascal(name))
        idx = len(self.decls)
        self.decls.append((iname, ""))
        keys: list[str] = []
        for d in objs:
            for k in d:
                if k not in keys:
                    keys.append(k)
        ro = "readonly " if self.readonly else ""
        body = []
        for k in keys:
            present = [d[k] for d in objs if k in d]
            t = self.union(present, k, depth)
            opt = "?" if len(present) < len(objs) else ""
            key = k if _IDENT.match(k) and k not in _TS_RESERVED else dump_json(k, None)
            body.append(f"  {ro}{key}{opt}: {t};")
        ex = "export " if self.export else ""
        inner = "\n".join(body)
        if self.style == "type":
            text = f"{ex}type {iname} = {{\n{inner}\n}};" if body else f"{ex}type {iname} = Record<string, never>;"
        else:
            text = f"{ex}interface {iname} {{\n{inner}\n}}" if body else f"{ex}interface {iname} {{}}"
        self.decls[idx] = (iname, text)
        return iname


@devtool
def json_to_typescript(o: Opts) -> R:
    value = load_json(text_in(o, label="some JSON"))
    root = _pascal(o.str("rootName", "Root", max_len=60) or "Root")
    b = _TsBuilder(choice(o, "style", ("interface", "type"), "interface"), o.bool("readonly", False), o.bool("exportTypes", True))
    b.names.add(root)
    if isinstance(value, dict):
        b.names.discard(root)
        b.interface([value], root, 0)
        out = "\n\n".join(t for _, t in b.decls)
    else:
        expr = b.union([value], root)
        ex = "export " if b.export else ""
        head = f"{ex}type {root} = {expr};"
        out = "\n\n".join([head] + [t for _, t in b.decls])
    return R(out + "\n", "types.ts", {"types": len(b.decls) or 1})


# ----------------------------------------------------------------------------------------------------------------- SQL
@devtool
def sql_formatter(o: Opts) -> R:
    import sqlparse
    text = text_in(o, label="some SQL")
    try:
        out = sqlparse.format(
            text, reindent=True, keyword_case=choice(o, "keywordCase", ("upper", "lower", "capitalize", "preserve"), "upper").replace("preserve", "") or None,
            indent_width=int(choice(o, "indent", ("2", "4", "8"), "2")), strip_comments=o.bool("stripComments", False), comma_first=o.bool("commaFirst", False),
            use_space_around_operators=True)
    except Exception:
        raise ToolError("INVALID_SQL", "This SQL could not be formatted. Check for unbalanced quotes or brackets.") from None
    return R(out.strip() + "\n", "formatted.sql")


# ----------------------------------------------------------------------------------------------------------------- .env
_ENV_LINE = re.compile(r"^([A-Za-z_][A-Za-z0-9_.\-]*)[ \t]*=[ \t]*(.*)$")
_ESC = {"n": "\n", "t": "\t", "r": "\r", '"': '"', "\\": "\\", "$": "$"}


def _env_value(rest: str, n: int) -> str:
    if rest.startswith('"'):
        out, i = [], 1
        while i < len(rest):
            c = rest[i]
            if c == "\\" and i + 1 < len(rest):
                out.append(_ESC.get(rest[i + 1], "\\" + rest[i + 1]))
                i += 2
                continue
            if c == '"':
                tail = rest[i + 1:].strip()
                if tail and not tail.startswith("#"):
                    raise ToolError("INVALID_ENV", f"Line {n}: unexpected text after the closing quote.")
                return "".join(out)
            out.append(c)
            i += 1
        raise ToolError("INVALID_ENV", f"Line {n}: the double quote is never closed.")
    if rest.startswith("'"):
        end = rest.find("'", 1)
        if end < 0:
            raise ToolError("INVALID_ENV", f"Line {n}: the single quote is never closed.")
        tail = rest[end + 1:].strip()
        if tail and not tail.startswith("#"):
            raise ToolError("INVALID_ENV", f"Line {n}: unexpected text after the closing quote.")
        return rest[1:end]
    m = re.search(r"[ \t]+#", rest)
    return (rest[:m.start()] if m else rest).strip()


def _typed(s: str) -> Any:
    if s in ("true", "false"):
        return s == "true"
    if re.fullmatch(r"-?(0|[1-9]\d{0,17})", s):
        return int(s)
    if re.fullmatch(r"-?(0|[1-9]\d{0,17})\.\d{1,17}", s):
        return float(s)
    return s


@devtool
def env_to_json(o: Opts) -> R:
    text = text_in(o, label="the contents of a .env file")
    out: dict[str, Any] = {}
    dupes = 0
    for n, raw in enumerate(lines_of(text), 1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[7:].lstrip()
        m = _ENV_LINE.match(line)
        if not m:
            raise ToolError("INVALID_ENV", f"Line {n}: expected KEY=value.")
        val = _env_value(m.group(2).strip(), n)
        dupes += m.group(1) in out
        out[m.group(1)] = _typed(val) if (o.bool("parseTypes", False) and not m.group(2).strip()[:1] in ("'", '"')) else val
    if not out:
        raise ToolError("INVALID_ENV", "No KEY=value lines were found.")
    return R(dump_json(out, indent_option(o), o.bool("sortKeys", False)) + "\n", "env.json", {"variables": len(out), "duplicates": dupes})
