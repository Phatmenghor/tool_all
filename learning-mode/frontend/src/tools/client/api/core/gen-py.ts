/* API Tools: Python templates (requests, HTTPX, FastAPI, Flask, Django REST Framework). */
import {
  hasBody,
  headerParams,
  ident,
  jsonLit,
  kebab,
  lit,
  queryParams,
  type ApiEndpoint,
  type ApiField,
  type FieldType,
  type GenCtx,
  type GenFile,
} from "./endpoints";
import { AUTH_ENV, opDoc, planDtos, strictRoutes, type DtoDef } from "./gen-util";

const L = (s: string): string => lit(s, "py");
const sn = (s: string): string => ident(s, "snake", "param");
const PY: Record<FieldType, string> = {
  string: "str",
  integer: "int",
  number: "float",
  boolean: "bool",
  array: "list[Any]",
  object: "dict[str, Any]",
  any: "Any",
};
const pyT = (f: { type: FieldType; itemType?: FieldType }): string =>
  f.type === "array" && f.itemType && !["array", "object", "any"].includes(f.itemType) ? `list[${PY[f.itemType]}]` : PY[f.type];
const ptype = (t: FieldType): string => (t === "array" || t === "object" || t === "any" ? "str" : PY[t]);
const pathExpr = (e: ApiEndpoint): string =>
  e.parts.map((p) => ("lit" in p ? L(p.lit) : `quote(str(${sn(p.param.ident)}), safe="")`)).join(" + ") || '""';
const dictOf = (ps: { name: string; ident: string }[]): string => `{${ps.map((p) => `${L(p.name)}: ${sn(p.ident)}`).join(", ")}}`;
const isIdentifier = (s: string): boolean =>
  /^[A-Za-z_][A-Za-z0-9_]*$/.test(s) &&
  !/^(False|None|True|and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield|match|case|type)$/.test(
    s,
  );

/** Method signature pieces: path params, body, query params, header params (optional ones default to None). */
function sigOf(e: ApiEndpoint, bodyType: string): string {
  const req: string[] = [];
  const opt: string[] = [];
  for (const p of e.params.filter((x) => x.in === "path")) req.push(`${sn(p.ident)}: ${ptype(p.type)}`);
  if (hasBody(e)) req.push(`body: ${bodyType}`);
  for (const p of e.params.filter((x) => x.in !== "path")) opt.push(`${sn(p.ident)}: Optional[${ptype(p.type)}] = None`);
  return ["self", ...req, ...opt].join(", ");
}

function clientAuth(ctx: GenCtx): { init: string[]; headers: string[]; auth: string } {
  switch (ctx.auth) {
    case "bearer":
      return {
        init: [`self.token = token or os.environ.get(${L(AUTH_ENV.token)})`],
        headers: [`if self.token:`, `    headers["Authorization"] = "Bearer " + self.token`],
        auth: "",
      };
    case "api-key":
      return {
        init: [`self.api_key = api_key or os.environ.get(${L(AUTH_ENV.key)})`],
        headers: [`if self.api_key:`, `    headers[${L(ctx.apiKeyHeader)}] = self.api_key`],
        auth: "",
      };
    case "basic":
      return {
        init: [
          `self.username = username or os.environ.get(${L(AUTH_ENV.user)})`,
          `self.password = password or os.environ.get(${L(AUTH_ENV.pass)})`,
        ],
        headers: [],
        auth: `auth=(self.username, self.password) if self.username is not None and self.password is not None else None`,
      };
    default:
      return { init: [], headers: [], auth: "" };
  }
}
const authArgs = (ctx: GenCtx): string =>
  ctx.auth === "bearer"
    ? ", token: Optional[str] = None"
    : ctx.auth === "api-key"
      ? ", api_key: Optional[str] = None"
      : ctx.auth === "basic"
        ? ", username: Optional[str] = None, password: Optional[str] = None"
        : "";

const ERR_CLS = `class ApiError(Exception):
    """Raised for every HTTP status >= 400."""

    def __init__(self, status: int, body: str) -> None:
        super().__init__(f"HTTP {status}")
        self.status = status
        self.body = body
`;

export function pythonClient(ctx: GenCtx, lib: "requests" | "httpx"): GenFile[] {
  const au = clientAuth(ctx);
  const dto = (e: ApiEndpoint): string => (e.body?.contentType === "form" ? "dict[str, str]" : "Any");
  const make = (cls: string, isAsync: boolean): string => {
    const a = isAsync ? "async " : "";
    const aw = isAsync ? "await " : "";
    const ops = ctx.model.endpoints.map((e) => {
      const call = `${aw}self._request(${L(e.method)}, ${pathExpr(e)}, params=${dictOf(queryParams(e))}, headers=${dictOf(headerParams(e))}${hasBody(e) ? (e.body?.contentType === "form" ? ", data=body" : ", json=body") : ""})`;
      return `    ${a}def ${sn(e.name)}(${sigOf(e, dto(e))}) -> Any:\n        """${opDoc(e).replace(/"/g, "'").replace(/\\/g, "/")}"""\n        return ${call}`;
    });
    const ctor =
      lib === "requests"
        ? `        self.session = session or requests.Session()`
        : isAsync
          ? `        self.session = client or httpx.AsyncClient(timeout=timeout, follow_redirects=False)`
          : `        self.session = client or httpx.Client(timeout=timeout, follow_redirects=False)`;
    const sendKw = `params={k: v for k, v in (params or {}).items() if v is not None}, headers=headers${hasAnyBody(ctx) ? ", json=json, data=data" : ""}${au.auth ? ", " + au.auth : ""}`;
    const send =
      lib === "requests"
        ? `        resp = self.session.request(method, self.base_url + path, ${sendKw}, timeout=self.timeout)`
        : `        resp = ${aw}self.session.request(method, self.base_url + path, ${sendKw})`;
    const clientParam =
      lib === "requests"
        ? "session: Optional[requests.Session] = None"
        : isAsync
          ? "client: Optional[httpx.AsyncClient] = None"
          : "client: Optional[httpx.Client] = None";
    return `class ${cls}:
    def __init__(self, base_url: str = ${L(ctx.baseUrl)}, timeout: float = 30.0${authArgs(ctx)}, ${clientParam}) -> None:
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
${ctor}
${au.init.map((l) => "        " + l).join("\n")}

    ${a}def _request(self, method: str, path: str, *, params: Optional[dict] = None, headers: Optional[dict] = None, json: Any = None, data: Any = None) -> Any:
        headers = {"Accept": "application/json", **{k: str(v) for k, v in (headers or {}).items() if v is not None}}
${au.headers.map((l) => "        " + l).join("\n")}
${send}
        if resp.status_code >= 400:
            raise ApiError(resp.status_code, resp.text[:2000])
        if not resp.content:
            return None
        try:
            return resp.json()
        except ValueError:
            return resp.text
${isAsync ? `\n    async def aclose(self) -> None:\n        await self.session.aclose()\n` : ""}
${ops.join("\n\n")}
`;
  };
  const imports = lib === "requests" ? "import requests" : "import httpx";
  const classes = lib === "httpx" ? `${make(ctx.className, false)}\n\n${make("Async" + ctx.className, true)}` : make(ctx.className, false);
  const src = `"""Generated API client. Credentials are read from the constructor or from environment variables; never hard-code secrets."""
from __future__ import annotations

import os
from typing import Any, Optional
from urllib.parse import quote

${imports}


${ERR_CLS}

${classes}`;
  return [{ path: `${kebab(ctx.className).replace(/-/g, "_")}.py`, content: src.replace(/\n{4,}/g, "\n\n\n").replace(/^ +\n/gm, "") }];
}
const hasAnyBody = (ctx: GenCtx): boolean => ctx.model.endpoints.some(hasBody);

/* ------------------------------------------------------------------------------------------- servers */

function pydanticModels(defs: DtoDef[]): string {
  return defs
    .map((d) => {
      const lines = d.fields.map((f) => {
        const name = isIdentifier(f.name) ? f.name : sn(f.ident);
        const alias = name !== f.name ? `Field(${f.required ? "..." : "None"}, alias=${L(f.name)})` : "";
        const t = f.required ? pyT(f) : `Optional[${pyT(f)}]`;
        return `    ${name}: ${t}${alias ? ` = ${alias}` : f.required ? "" : " = None"}`;
      });
      return `class ${d.name}(BaseModel):\n    model_config = ConfigDict(populate_by_name=True)\n${lines.join("\n") || "    pass"}`;
    })
    .join("\n\n\n");
}
const fastPath = (e: ApiEndpoint): string => e.parts.map((p) => ("lit" in p ? p.lit : `{${sn(p.param.ident)}}`)).join("");
const requiredOf = (e: ApiEndpoint): string[] => (e.body?.fields ?? []).filter((f) => f.required).map((f) => f.name);

export function fastApiServer(ctx: GenCtx): GenFile[] {
  strictRoutes(ctx);
  const plan = planDtos(ctx.model);
  const auth =
    ctx.auth === "none"
      ? ""
      : `

${
  ctx.auth === "bearer"
    ? `bearer_scheme = HTTPBearer(auto_error=False)


def require_auth(credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme)) -> None:
    expected = os.environ.get(${L(AUTH_ENV.token)})
    if not expected or credentials is None or not secrets.compare_digest(credentials.credentials, expected):
        raise HTTPException(status_code=401, detail="unauthorized")`
    : ctx.auth === "api-key"
      ? `api_key_header = APIKeyHeader(name=${L(ctx.apiKeyHeader)}, auto_error=False)


def require_auth(api_key: Optional[str] = Depends(api_key_header)) -> None:
    expected = os.environ.get(${L(AUTH_ENV.key)})
    if not expected or not api_key or not secrets.compare_digest(api_key, expected):
        raise HTTPException(status_code=401, detail="unauthorized")`
      : `basic_scheme = HTTPBasic(auto_error=False)


def require_auth(credentials: Optional[HTTPBasicCredentials] = Depends(basic_scheme)) -> None:
    user = os.environ.get(${L(AUTH_ENV.user)})
    password = os.environ.get(${L(AUTH_ENV.pass)})
    if not user or not password or credentials is None:
        raise HTTPException(status_code=401, detail="unauthorized")
    if not (secrets.compare_digest(credentials.username, user) and secrets.compare_digest(credentials.password, password)):
        raise HTTPException(status_code=401, detail="unauthorized")`
}
`;
  const sec =
    ctx.auth === "bearer"
      ? "from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer"
      : ctx.auth === "api-key"
        ? "from fastapi.security import APIKeyHeader"
        : ctx.auth === "basic"
          ? "from fastapi.security import HTTPBasic, HTTPBasicCredentials"
          : "";
  const routes = ctx.model.endpoints.map((e) => {
    const ps: string[] = [];
    for (const p of e.params.filter((x) => x.in === "path")) ps.push(`${sn(p.ident)}: ${ptype(p.type)}`);
    const rq = plan.req.get(e);
    if (hasBody(e)) ps.push(`body: ${rq ? rq.name : "Any = Body(...)"}`);
    for (const p of queryParams(e))
      ps.push(`${sn(p.ident)}: Optional[${ptype(p.type)}] = Query(None${sn(p.ident) !== p.name ? `, alias=${L(p.name)}` : ""})`);
    for (const p of headerParams(e)) ps.push(`${sn(p.ident)}: Optional[${ptype(p.type)}] = Header(None, alias=${L(p.name)})`);
    const rs = plan.res.get(e);
    const rm = rs ? `, response_model=${rs.array ? `list[${rs.dto.name}]` : rs.dto.name}` : "";
    const noBody = e.status === 204 || !e.response || e.method === "HEAD";
    const decorator = `@app.${e.method.toLowerCase()}(${L(fastPath(e))}, status_code=${e.status}${noBody ? ", response_class=Response" : rm}, operation_id=${L(e.name)})`;
    return `${decorator}\ndef ${sn(e.name)}(${ps.join(", ")}):\n    """${opDoc(e).replace(/"/g, "'").replace(/\\/g, "/")}"""\n    # TODO: replace the fixed sample response with real logic.\n    return ${noBody ? `Response(status_code=${e.status})` : `json.loads(${jsonLit(e.response!.example, "py")})`}`;
  });
  const src = `import json
import os
import secrets
from typing import Any, Optional

from fastapi import Body, Depends, FastAPI, Header, HTTPException, Query, Response
${sec}
from pydantic import BaseModel, ConfigDict, Field
${auth}

app = FastAPI(title=${L(ctx.model.title)}${ctx.auth === "none" ? "" : ", dependencies=[Depends(require_auth)]"})


${plan.defs.length ? pydanticModels(plan.defs) + "\n\n\n" : ""}${routes.join("\n\n\n")}
`;
  return [
    { path: "main.py", content: src.replace(/\n{4,}/g, "\n\n\n") },
    { path: "requirements.txt", content: "fastapi>=0.115\nuvicorn[standard]>=0.30\npydantic>=2.7\n" },
  ];
}

const FLASK_CONV: Record<string, string> = {
  integer: "int:",
  number: "float:",
  string: "string:",
  boolean: "string:",
  array: "string:",
  object: "string:",
  any: "string:",
};

export function flaskServer(ctx: GenCtx): GenFile[] {
  strictRoutes(ctx);
  const guard =
    ctx.auth === "none"
      ? ""
      : `
def _authorized() -> bool:
${
  ctx.auth === "bearer"
    ? `    expected = os.environ.get(${L(AUTH_ENV.token)})
    got = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
    return bool(expected and got and secrets.compare_digest(got, expected))`
    : ctx.auth === "api-key"
      ? `    expected = os.environ.get(${L(AUTH_ENV.key)})
    got = request.headers.get(${L(ctx.apiKeyHeader)}, "")
    return bool(expected and got and secrets.compare_digest(got, expected))`
      : `    user = os.environ.get(${L(AUTH_ENV.user)})
    password = os.environ.get(${L(AUTH_ENV.pass)})
    auth = request.authorization
    return bool(user and password and auth and secrets.compare_digest(auth.username or "", user) and secrets.compare_digest(auth.password or "", password))`
}


@app.before_request
def _require_auth():
    if not _authorized():
        return jsonify(error="unauthorized"), 401

`;
  const routes = ctx.model.endpoints.map((e) => {
    const route = e.parts.map((p) => ("lit" in p ? p.lit : `<${FLASK_CONV[p.param.type]}${sn(p.param.ident)}>`)).join("");
    const args = e.params.filter((p) => p.in === "path").map((p) => sn(p.ident));
    const lines: string[] = [
      `@app.route(${L(route)}, methods=[${L(e.method)}])`,
      `def ${sn(e.name)}(${args.join(", ")}):`,
      `    """${opDoc(e).replace(/"/g, "'").replace(/\\/g, "/")}"""`,
    ];
    if (queryParams(e).length)
      lines.push(
        `    query = {${queryParams(e)
          .map((p) => `${L(p.name)}: request.args.get(${L(p.name)})`)
          .join(", ")}}  # TODO: use the query parameters`,
      );
    if (hasBody(e)) {
      lines.push(
        `    body = request.get_json(silent=True)`,
        `    if not isinstance(body, dict):`,
        `        return jsonify(error="JSON object expected"), 400`,
      );
      const req = requiredOf(e);
      if (req.length)
        lines.push(
          `    missing = [k for k in json.loads(${jsonLit(req, "py")}) if k not in body]`,
          `    if missing:`,
          `        return jsonify(error="missing fields", fields=missing), 400`,
        );
    }
    lines.push(`    # TODO: replace the fixed sample response with real logic.`);
    lines.push(
      e.response && e.status !== 204 && e.method !== "HEAD"
        ? `    return jsonify(json.loads(${jsonLit(e.response.example, "py")})), ${e.status}`
        : `    return "", ${e.status}`,
    );
    return lines.join("\n");
  });
  const src = `import json
import os
import secrets

from flask import Flask, jsonify, request

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 100 * 1024
${guard}

${routes.join("\n\n\n")}


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", "5000")))
`;
  return [
    { path: "app.py", content: src.replace(/\n{4,}/g, "\n\n\n") },
    { path: "requirements.txt", content: "Flask>=3.0\n" },
  ];
}

const DRF_FIELD: Record<FieldType, string> = {
  string: "CharField",
  integer: "IntegerField",
  number: "FloatField",
  boolean: "BooleanField",
  array: "ListField",
  object: "DictField",
  any: "JSONField",
};

export function djangoRestServer(ctx: GenCtx): GenFile[] {
  strictRoutes(ctx);
  const plan = planDtos(ctx.model);
  const ser = plan.defs.map((d) => {
    const inline = d.fields.filter((f) => isIdentifier(f.name));
    const odd = d.fields.filter((f) => !isIdentifier(f.name));
    const field = (f: ApiField): string =>
      `serializers.${DRF_FIELD[f.type]}(${f.type === "array" ? "child=serializers.JSONField(), " : ""}required=${f.required ? "True" : "False"}${f.required ? "" : ", allow_null=True"})`;
    return `class ${d.name}Serializer(serializers.Serializer):\n${inline.map((f) => `    ${f.name} = ${field(f)}`).join("\n") || "    pass"}\n${odd.map((f) => `\n# Wire name ${L(f.name)} is not a Python identifier: declare it dynamically.\n${d.name}Serializer._declared_fields[${L(f.name)}] = ${field(f)}`).join("\n")}`;
  });
  const byPath = new Map<string, ApiEndpoint[]>();
  for (const e of ctx.model.endpoints) byPath.set(e.path, [...(byPath.get(e.path) ?? []), e]);
  const perm =
    ctx.auth === "none"
      ? ""
      : `

class HasApiCredential(BasePermission):
    """Checks the credential against an environment variable (constant-time comparison)."""

    def has_permission(self, request, view):
${
  ctx.auth === "bearer"
    ? `        expected = os.environ.get(${L(AUTH_ENV.token)})
        got = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
        return bool(expected and got and secrets.compare_digest(got, expected))`
    : ctx.auth === "api-key"
      ? `        expected = os.environ.get(${L(AUTH_ENV.key)})
        got = request.headers.get(${L(ctx.apiKeyHeader)}, "")
        return bool(expected and got and secrets.compare_digest(got, expected))`
      : `        user = os.environ.get(${L(AUTH_ENV.user)})
        password = os.environ.get(${L(AUTH_ENV.pass)})
        header = request.headers.get("Authorization", "")
        if not (user and password and header.startswith("Basic ")):
            return False
        try:
            given_user, _, given_password = base64.b64decode(header[6:]).decode("utf-8").partition(":")
        except (ValueError, UnicodeDecodeError):
            return False
        return secrets.compare_digest(given_user, user) and secrets.compare_digest(given_password, password)`
}
`;
  const views: string[] = [];
  const urls: string[] = [];
  let n = 0;
  for (const [, eps] of byPath) {
    const cls = `${ident(eps[0].name, "pascal", "Endpoint")}View`;
    const route = eps[0].parts
      .map((p) => ("lit" in p ? p.lit : `<${p.param.type === "integer" ? "int:" : "str:"}${sn(p.param.ident)}>`))
      .join("")
      .replace(/^\//, "");
    const seen = new Set<string>();
    const methods = eps
      .filter((e) => (seen.has(e.method) ? false : (seen.add(e.method), true)))
      .map((e) => {
        const args = e.params.filter((p) => p.in === "path").map((p) => sn(p.ident));
        const rq = plan.req.get(e);
        const lines = [
          `    def ${e.method.toLowerCase()}(self, request${args.map((a) => `, ${a}`).join("")}):`,
          `        """${opDoc(e).replace(/"/g, "'").replace(/\\/g, "/")}"""`,
        ];
        if (hasBody(e) && rq)
          lines.push(`        serializer = ${rq.name}Serializer(data=request.data)`, `        serializer.is_valid(raise_exception=True)`);
        else if (hasBody(e))
          lines.push(
            `        if not isinstance(request.data, (dict, list)):`,
            `            return Response({"error": "JSON expected"}, status=400)`,
          );
        lines.push(`        # TODO: replace the fixed sample response with real logic.`);
        lines.push(
          e.response && e.status !== 204 && e.method !== "HEAD"
            ? `        return Response(json.loads(${jsonLit(e.response.example, "py")}), status=${e.status})`
            : `        return Response(status=${e.status})`,
        );
        return lines.join("\n");
      });
    views.push(
      `class ${cls}(APIView):\n${ctx.auth === "none" ? "" : "    permission_classes = [HasApiCredential]\n\n"}${methods.join("\n\n")}`,
    );
    urls.push(`    path(${L(route)}, views.${cls}.as_view(), name=${L(sn(eps[0].name) + (n++ ? "" : ""))}),`);
  }
  const viewSrc = `${ctx.auth === "basic" ? "import base64\n" : ""}import json
${ctx.auth === "none" ? "" : "import os\nimport secrets\n"}
${ctx.auth === "none" ? "" : "from rest_framework.permissions import BasePermission\n"}from rest_framework.response import Response
from rest_framework.views import APIView
${plan.defs.length ? `\nfrom .serializers import ${plan.defs.map((d) => d.name + "Serializer").join(", ")}\n` : ""}${perm}

${views.join("\n\n\n")}
`;
  const files: GenFile[] = [
    { path: "api/views.py", content: viewSrc.replace(/\n{4,}/g, "\n\n\n") },
    { path: "api/urls.py", content: `from django.urls import path\n\nfrom . import views\n\nurlpatterns = [\n${urls.join("\n")}\n]\n` },
  ];
  if (plan.defs.length)
    files.push({ path: "api/serializers.py", content: `from rest_framework import serializers\n\n\n${ser.join("\n\n\n")}\n` });
  return files;
}
