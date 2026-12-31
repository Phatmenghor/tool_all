/* API Tools: PowerShell and Bash (curl) request script templates. */
import {
  hasBody,
  headerParams,
  ident,
  jsonText,
  lit,
  pascal,
  queryParams,
  type ApiEndpoint,
  type FieldType,
  type GenCtx,
  type GenFile,
} from "./endpoints";
import { AUTH_ENV, opDoc } from "./gen-util";

const PS = (s: string): string => lit(s, "ps");
const SH = (s: string): string => lit(s, "sh");
const PS_RESERVED = new Set(
  "input args error host home pid pwd matches this true false null pshome profile psitem foreach switch event sender args myinvocation psboundparameters pscmdlet verbose debug erroraction warningaction informationaction outvariable outbuffer pipelinevariable".split(
    " ",
  ),
);
const psName = (s: string): string => {
  const n = pascal(s) || "Value";
  return PS_RESERVED.has(n.toLowerCase()) ? `${n}Value` : n;
};
const PST: Record<FieldType, string> = {
  string: "string",
  integer: "long",
  number: "double",
  boolean: "bool",
  array: "string",
  object: "string",
  any: "string",
};
const cmt1 = (e: ApiEndpoint): string => opDoc(e).replace(/[\r\n#<>]+/g, " ");

export function powershellScript(ctx: GenCtx): GenFile[] {
  const fns = ctx.model.endpoints.map((e) => {
    const ps: string[] = [];
    for (const p of e.params.filter((x) => x.in === "path")) ps.push(`        [Parameter(Mandatory)] [${PST[p.type]}]$${psName(p.ident)}`);
    if (hasBody(e))
      ps.push(
        `        [Parameter(Mandatory)] ${e.body?.contentType === "form" ? "[hashtable]" : "$"}${e.body?.contentType === "form" ? "$Body" : "Body"}`,
      );
    for (const p of [...queryParams(e), ...headerParams(e)]) ps.push(`        [${PST[p.type]}]$${psName(p.ident)}`);
    const path =
      e.parts.map((p) => ("lit" in p ? PS(p.lit) : `[Uri]::EscapeDataString([string]$${psName(p.param.ident)})`)).join(" + ") || "''";
    const q = queryParams(e)
      .map((p) => `    if ($PSBoundParameters.ContainsKey(${PS(psName(p.ident))})) { $query[${PS(p.name)}] = $${psName(p.ident)} }`)
      .join("\n");
    const h = headerParams(e)
      .map(
        (p) => `    if ($PSBoundParameters.ContainsKey(${PS(psName(p.ident))})) { $headers[${PS(p.name)}] = [string]$${psName(p.ident)} }`,
      )
      .join("\n");
    return `# ${cmt1(e)}
function Invoke-${pascal(ctx.className).replace(/Client$/, "")}${pascal(e.name)} {
    [CmdletBinding()]
    param(
${ps.join(",\n")}
    )
    $query = @{}
    $headers = @{}
${q}
${h}
    Invoke-ApiRequest -Method ${PS(e.method)} -Path (${path}) -Query $query -Headers $headers${hasBody(e) ? ` -Body $Body${e.body?.contentType === "form" ? " -Form" : ""}` : ""}
}`;
  });
  const auth =
    ctx.auth === "bearer"
      ? `    if ($env:${AUTH_ENV.token}) { $Headers['Authorization'] = 'Bearer ' + $env:${AUTH_ENV.token} }`
      : ctx.auth === "api-key"
        ? `    if ($env:${AUTH_ENV.key}) { $Headers[${PS(ctx.apiKeyHeader)}] = $env:${AUTH_ENV.key} }`
        : ctx.auth === "basic"
          ? `    if ($env:${AUTH_ENV.user}) { $Headers['Authorization'] = 'Basic ' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($env:${AUTH_ENV.user} + ':' + $env:${AUTH_ENV.pass})) }`
          : "";
  const src = `<#
 Generated PowerShell helpers for ${PS(ctx.model.title).slice(1, -1).replace(/#>/g, "")}.
 Credentials are read from environment variables (never hard-code secrets). Works on Windows PowerShell 5.1 and PowerShell 7+.
#>
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$script:BaseUrl = if ($env:API_BASE_URL) { $env:API_BASE_URL.TrimEnd('/') } else { ${PS(ctx.baseUrl)} }

function Invoke-ApiRequest {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)] [string]$Method,
        [Parameter(Mandatory)] [string]$Path,
        [hashtable]$Query = @{},
        [hashtable]$Headers = @{},
        $Body = $null,
        [switch]$Form
    )
    $uri = $script:BaseUrl + $Path
    $pairs = foreach ($k in $Query.Keys) {
        $v = $Query[$k]
        if ($v -is [bool]) { $v = $v.ToString().ToLowerInvariant() }
        [Uri]::EscapeDataString([string]$k) + '=' + [Uri]::EscapeDataString([string]$v)
    }
    if ($pairs) { $uri += '?' + ($pairs -join '&') }
    $Headers['Accept'] = 'application/json'
${auth}
    $params = @{ Uri = $uri; Method = $Method; Headers = $Headers; TimeoutSec = 30; MaximumRedirection = 0 }
    if ($Form) {
        $params.Body = $Body
        $params.ContentType = 'application/x-www-form-urlencoded'
    } elseif ($null -ne $Body) {
        $params.Body = ($Body | ConvertTo-Json -Depth 20 -Compress)
        $params.ContentType = 'application/json'
    }
    Invoke-RestMethod @params
}

${fns.join("\n\n")}
`;
  return [{ path: `${pascal(ctx.className)}.ps1`, content: src.replace(/\n{3,}/g, "\n\n") }];
}

const urlenc = `urlenc() {
  local LC_ALL=C s="$1" i c h out=""
  for ((i = 0; i < \${#s}; i++)); do
    c="\${s:i:1}"
    case "$c" in
      [a-zA-Z0-9.~_-]) out+="$c" ;;
      *) printf -v h '%%%02X' "'$c"; out+="$h" ;;
    esac
  done
  printf '%s' "$out"
}`;

export function shellScript(ctx: GenCtx): GenFile[] {
  const fns = ctx.model.endpoints.map((e) => {
    const names: string[] = [];
    const lines: string[] = [];
    let n = 1;
    for (const p of e.params.filter((x) => x.in === "path")) {
      const v = `p_${ident(p.ident, "snake", "p")}`;
      lines.push(
        `  local ${v}="\${${n}:?missing ${SH(p.name)
          .slice(1, -1)
          .replace(/[}"$`\\]/g, "")}}"`,
      );
      names.push(v);
      n++;
    }
    let bodyVar = "";
    if (hasBody(e)) {
      lines.push(`  local body="\${${n}:?missing request body}"`);
      bodyVar = "body";
      n++;
    }
    const opt = [...queryParams(e), ...headerParams(e)];
    for (const p of opt) {
      lines.push(`  local o_${ident(p.ident, "snake", "o")}="\${${n}:-}"`);
      n++;
    }
    const path = e.parts.map((p) => ("lit" in p ? SH(p.lit) : `"$(urlenc "$p_${ident(p.param.ident, "snake", "p")}")"`)).join("");
    const q = queryParams(e).map(
      (p) =>
        `  [[ -n "$o_${ident(p.ident, "snake", "o")}" ]] && qs+="\${qs:+&}$(urlenc ${SH(p.name)})=$(urlenc "$o_${ident(p.ident, "snake", "o")}")"`,
    );
    const h = headerParams(e).map(
      (p) =>
        `  [[ -n "$o_${ident(p.ident, "snake", "o")}" ]] && args+=(-H ${SH(p.name + ": ")}"\${o_${ident(p.ident, "snake", "o")}//[$'\\r\\n']/}")`,
    );
    return `# ${cmt1(e)}
api_${ident(e.name, "snake", "op")}() {
${lines.join("\n")}
  local qs="" args=()
${q.join("\n")}
${h.join("\n")}
  local url="$BASE_URL"${path}
  [[ -n "$qs" ]] && url+="?$qs"
  api_call ${SH(e.method)} "$url" ${bodyVar ? `"$body" ${e.body?.contentType === "form" ? "form" : "json"}` : ""}\${args[@]+"\${args[@]}"}
}`;
  });
  const authCfg =
    ctx.auth === "bearer"
      ? `  [[ -n "\${${AUTH_ENV.token}:-}" ]] && cfg+="header = \\"Authorization: Bearer $(cfg_escape "$${AUTH_ENV.token}")\\""$'\\n'`
      : ctx.auth === "api-key"
        ? `  [[ -n "\${${AUTH_ENV.key}:-}" ]] && cfg+="header = \\"${ctx.apiKeyHeader}: $(cfg_escape "$${AUTH_ENV.key}")\\""$'\\n'`
        : ctx.auth === "basic"
          ? `  [[ -n "\${${AUTH_ENV.user}:-}" ]] && cfg+="user = \\"$(cfg_escape "$${AUTH_ENV.user}"):$(cfg_escape "\${${AUTH_ENV.pass}:-}")\\""$'\\n'`
          : "";
  const src = `#!/usr/bin/env bash
# Generated curl based helpers for ${SH(ctx.model.title)
    .slice(1, -1)
    .replace(/[\r\n]/g, " ")}.
# Credentials are read from environment variables${ctx.auth === "none" ? " (none needed)" : ` (${ctx.auth === "basic" ? `${AUTH_ENV.user}, ${AUTH_ENV.pass}` : ctx.auth === "api-key" ? AUTH_ENV.key : AUTH_ENV.token})`} and passed to curl through a config pipe, so they never appear in the process list.
# Usage: ./api.sh <function> [arguments]   e.g. ./api.sh api_${ident(ctx.model.endpoints[0].name, "snake", "op")}
set -euo pipefail

BASE_URL="\${API_BASE_URL:-${SH(ctx.baseUrl)
    .slice(1, -1)
    .replace(/[$"`\\]/g, "")}}"
BASE_URL="\${BASE_URL%/}"

${urlenc}

cfg_escape() {
  local v="$1"
  v="\${v//\\\\/\\\\\\\\}"
  v="\${v//\\"/\\\\\\"}"
  printf '%s' "\${v//[$'\\r\\n']/}"
}

# api_call METHOD URL [BODY json|form] [extra curl args...]
api_call() {
  local method="$1" url="$2" body="\${3:-}" kind="\${4:-json}"
  shift $(( $# < 4 ? $# : 4 ))
  local cfg=""
${authCfg}
  local a=(--silent --show-error --fail-with-body --max-time 30 --proto '=http,https' --max-filesize 5000000 -X "$method" -H 'Accept: application/json')
  if [[ -n "$body" ]]; then
    if [[ "$kind" == form ]]; then
      a+=(-H 'Content-Type: application/x-www-form-urlencoded' --data "$body")
    else
      a+=(-H 'Content-Type: application/json' --data-binary "$body")
    fi
  fi
  curl "\${a[@]}" "$@" -K <(printf '%s' "$cfg") "$url"
  echo
}

${fns.join("\n\n")}

if [[ "\${BASH_SOURCE[0]}" == "$0" ]]; then
  if [[ $# -lt 1 ]]; then
    echo "usage: $0 <function> [arguments]" >&2
    exit 64
  fi
  case "$1" in api_*) "$@" ;; *) echo "unknown function: $1" >&2; exit 64 ;; esac
fi
`;
  void jsonText;
  return [{ path: "api.sh", content: src }];
}
