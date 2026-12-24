/* API Tools: C#, ASP.NET Core, PHP and Laravel templates. */
import {
  hasBody,
  headerParams,
  ident,
  jsonLit,
  lit,
  queryParams,
  type ApiEndpoint,
  type FieldType,
  type GenCtx,
  type GenFile,
} from "./endpoints";
import { AUTH_ENV, identPath, opDoc, planDtos, strictRoutes, type DtoDef } from "./gen-util";

const CS = (s: string): string => lit(s, "cs");
const PHP = (s: string): string => lit(s, "php");
const CST: Record<FieldType, string> = {
  string: "string",
  integer: "long",
  number: "double",
  boolean: "bool",
  array: "List<object>",
  object: "Dictionary<string, object>",
  any: "object",
};
const csT = (f: { type: FieldType; itemType?: FieldType }): string =>
  f.type === "array" && f.itemType && ["string", "integer", "number", "boolean"].includes(f.itemType)
    ? `List<${CST[f.itemType]}>`
    : CST[f.type];
const csP = (t: FieldType): string => (t === "array" || t === "object" || t === "any" ? "string" : CST[t]);
const P = (s: string): string => ident(s, "pascal", "Item");
const cmt = (e: ApiEndpoint): string => opDoc(e).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* ------------------------------------------------------------------------------------------- C# client */

export function csharpClient(ctx: GenCtx): GenFile[] {
  const ops = ctx.model.endpoints.map((e) => {
    const path =
      e.parts
        .map((p) =>
          "lit" in p ? CS(p.lit) : `Uri.EscapeDataString(Convert.ToString(${p.param.ident}, CultureInfo.InvariantCulture) ?? "")`,
        )
        .join(" + ") || '""';
    const q = queryParams(e);
    const ps = [
      ...e.params.filter((p) => p.in === "path").map((p) => `${csP(p.type)} ${p.ident}`),
      ...(hasBody(e) ? [e.body?.contentType === "form" ? "IDictionary<string, string> body" : "object body"] : []),
      ...[...q, ...headerParams(e)].map((p) => `${csP(p.type)}? ${p.ident} = null`),
      "CancellationToken cancellationToken = default",
    ];
    const hdrs = headerParams(e).map(
      (p) =>
        `            if (${p.ident} is not null) request.Headers.TryAddWithoutValidation(${CS(p.name)}, Convert.ToString(${p.ident}, CultureInfo.InvariantCulture));`,
    );
    const url = `_baseUrl + ${path}` + (q.length ? ` + Query(${q.map((p) => `(${CS(p.name)}, ${p.ident})`).join(", ")})` : "");
    const bodyLine = hasBody(e)
      ? e.body?.contentType === "form"
        ? `            request.Content = new FormUrlEncodedContent(body);`
        : `            request.Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");`
      : "";
    return `        /// <summary>${cmt(e)}</summary>
        public async Task<JsonElement?> ${P(e.name)}Async(${ps.join(", ")})
        {
            using var request = new HttpRequestMessage(new HttpMethod(${CS(e.method)}), ${url});
${[...hdrs, bodyLine].filter(Boolean).join("\n")}
            return await SendAsync(request, cancellationToken).ConfigureAwait(false);
        }`;
  });
  const authCode =
    ctx.auth === "bearer"
      ? `            var token = Environment.GetEnvironmentVariable(${CS(AUTH_ENV.token)});
            if (!string.IsNullOrEmpty(token)) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);`
      : ctx.auth === "api-key"
        ? `            var apiKey = Environment.GetEnvironmentVariable(${CS(AUTH_ENV.key)});
            if (!string.IsNullOrEmpty(apiKey)) request.Headers.TryAddWithoutValidation(${CS(ctx.apiKeyHeader)}, apiKey);`
        : ctx.auth === "basic"
          ? `            var user = Environment.GetEnvironmentVariable(${CS(AUTH_ENV.user)});
            var pass = Environment.GetEnvironmentVariable(${CS(AUTH_ENV.pass)});
            if (user is not null && pass is not null)
                request.Headers.Authorization = new AuthenticationHeaderValue("Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes(user + ":" + pass)));`
          : "";
  const src = `using System.Globalization;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace ${ctx.pkg}
{
    public sealed class ApiException : Exception
    {
        public int Status { get; }
        public string Body { get; }

        public ApiException(int status, string body) : base($"HTTP {status}")
        {
            Status = status;
            Body = body;
        }
    }

    /// <summary>Typed HttpClient wrapper. Credentials come from environment variables, never from source code.</summary>
    public sealed class ${ctx.className}
    {
        private readonly HttpClient _http;
        private readonly string _baseUrl;

        public ${ctx.className}(HttpClient? http = null, string? baseUrl = null)
        {
            _http = http ?? new HttpClient { Timeout = TimeSpan.FromSeconds(30) };
            _baseUrl = (baseUrl ?? ${CS(ctx.baseUrl)}).TrimEnd('/');
        }

        private static string Query(params (string Name, object? Value)[] pairs)
        {
            var sb = new StringBuilder();
            foreach (var (name, value) in pairs)
            {
                if (value is null) continue;
                var text = value is bool b ? (b ? "true" : "false") : Convert.ToString(value, CultureInfo.InvariantCulture) ?? "";
                sb.Append(sb.Length == 0 ? '?' : '&').Append(Uri.EscapeDataString(name)).Append('=').Append(Uri.EscapeDataString(text));
            }
            return sb.ToString();
        }

        private async Task<JsonElement?> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
${authCode}
            using var response = await _http.SendAsync(request, cancellationToken).ConfigureAwait(false);
            var text = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
            if (!response.IsSuccessStatusCode) throw new ApiException((int)response.StatusCode, text.Length > 2000 ? text[..2000] : text);
            if (string.IsNullOrWhiteSpace(text)) return null;
            try
            {
                using var doc = JsonDocument.Parse(text);
                return doc.RootElement.Clone();
            }
            catch (JsonException)
            {
                return JsonSerializer.SerializeToElement(text);
            }
        }

${ops.join("\n\n")}
    }
}
`;
  return [{ path: `${ctx.className}.cs`, content: src }];
}

/* ------------------------------------------------------------------------------------------- ASP.NET Core */

function csRecords(defs: DtoDef[], ns: string): string {
  const recs = defs.map((d) => {
    const props = d.fields.map(
      (f) =>
        `        ${f.required ? (f.type === "string" ? "[property: Required, property: JsonPropertyName(" : "[property: JsonPropertyName(") : "[property: JsonPropertyName("}${CS(f.name)})] ${csT(f)}${f.required ? "" : "?"} ${P(f.ident)}`,
    );
    return `    public sealed record ${d.name}(\n${props.join(",\n")});`;
  });
  return `using System.ComponentModel.DataAnnotations;\nusing System.Text.Json.Serialization;\n\nnamespace ${ns}\n{\n${recs.join("\n\n")}\n}\n`;
}

export function aspNetServer(ctx: GenCtx): GenFile[] {
  strictRoutes(ctx);
  const plan = planDtos(ctx.model);
  const route = (e: ApiEndpoint): string =>
    e.parts.map((p) => ("lit" in p ? p.lit : `{${p.param.ident}${p.param.type === "integer" ? ":long" : ""}}`)).join("");
  const actions = ctx.model.endpoints.map((e) => {
    const ps = [
      ...e.params.filter((p) => p.in === "path").map((p) => `[FromRoute(Name = ${CS(p.ident)})] ${csP(p.type)} ${p.ident}`),
      ...queryParams(e).map((p) => `[FromQuery(Name = ${CS(p.name)})] ${csP(p.type)}? ${p.ident} = null`),
      ...headerParams(e).map((p) => `[FromHeader(Name = ${CS(p.name)})] ${csP(p.type)}? ${p.ident} = null`),
    ];
    const rq = plan.req.get(e);
    if (hasBody(e)) ps.unshift(`[FromBody] ${rq ? rq.name : "System.Text.Json.JsonElement"} body`);
    // optional parameters must come last
    const required = ps.filter((x) => !x.includes(" = null"));
    const optional = ps.filter((x) => x.includes(" = null"));
    const verb = e.method[0] + e.method.slice(1).toLowerCase();
    const ret =
      e.response && e.status !== 204 && e.method !== "HEAD"
        ? `StatusCode(${e.status}, JsonSerializer.Deserialize<JsonElement>(${CS(JSON.stringify(e.response.example) ?? "null")}))`
        : `StatusCode(${e.status})`;
    return `        /// <summary>${cmt(e)}</summary>
        [Http${verb}(${CS(route(e))})]
        public IActionResult ${P(e.name)}(${[...required, ...optional].join(", ")})
        {
            // TODO: replace the fixed sample response with real logic.
            return ${ret};
        }`;
  });
  const controller = `using System.Text.Json;
using Microsoft.AspNetCore.Mvc;

namespace ${ctx.pkg}.Controllers
{
    [ApiController]
    public sealed class ${P(ctx.resource)}Controller : ControllerBase
    {
${actions.join("\n\n")}
    }
}
`;
  const authMw =
    ctx.auth === "none"
      ? ""
      : `
app.Use(async (context, next) =>
{
    static bool Same(string? a, string? b) =>
        a is not null && b is not null && System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(System.Text.Encoding.UTF8.GetBytes(a), System.Text.Encoding.UTF8.GetBytes(b));
${
  ctx.auth === "bearer"
    ? `    var expected = Environment.GetEnvironmentVariable(${CS(AUTH_ENV.token)});
    var given = context.Request.Headers.Authorization.ToString().Replace("Bearer ", "", StringComparison.OrdinalIgnoreCase).Trim();
    var ok = !string.IsNullOrEmpty(expected) && Same(given, expected);`
    : ctx.auth === "api-key"
      ? `    var expected = Environment.GetEnvironmentVariable(${CS(AUTH_ENV.key)});
    var ok = !string.IsNullOrEmpty(expected) && Same(context.Request.Headers[${CS(ctx.apiKeyHeader)}].ToString(), expected);`
      : `    var user = Environment.GetEnvironmentVariable(${CS(AUTH_ENV.user)});
    var pass = Environment.GetEnvironmentVariable(${CS(AUTH_ENV.pass)});
    var expected = "Basic " + Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(user + ":" + pass));
    var ok = !string.IsNullOrEmpty(user) && !string.IsNullOrEmpty(pass) && Same(context.Request.Headers.Authorization.ToString(), expected);`
}
    if (!ok)
    {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        return;
    }
    await next();
});
`;
  const program = `var builder = WebApplication.CreateBuilder(args);
builder.Services.AddControllers();

var app = builder.Build();
${authMw}app.MapControllers();
app.Run();
`;
  const csproj = `<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net8.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <RootNamespace>${ctx.pkg}</RootNamespace>
  </PropertyGroup>
</Project>
`;
  const files: GenFile[] = [
    { path: "Program.cs", content: program },
    { path: `Controllers/${P(ctx.resource)}Controller.cs`, content: controller },
    { path: "Api.csproj", content: csproj },
  ];
  if (plan.defs.length) files.push({ path: "Models/Dtos.cs", content: csRecords(plan.defs, ctx.pkg + ".Controllers") });
  return files;
}

/* ------------------------------------------------------------------------------------------- PHP */

const phpNs = (pkg: string): string => pkg.replace(/\./g, "\\");
const phpPath = (e: ApiEndpoint): string =>
  e.parts.map((p) => ("lit" in p ? PHP(p.lit) : `rawurlencode((string) $${p.param.ident})`)).join(" . ") || "''";
const phpPairs = (ps: { name: string; ident: string }[]): string => `[${ps.map((p) => `${PHP(p.name)} => $${p.ident}`).join(", ")}]`;

export function phpClient(ctx: GenCtx): GenFile[] {
  const phpT = (t: FieldType): string => (t === "integer" ? "int" : t === "number" ? "float" : t === "boolean" ? "bool" : "string");
  const ops = ctx.model.endpoints.map((e) => {
    const req = e.params.filter((p) => p.in === "path").map((p) => `${phpT(p.type)} $${p.ident}`);
    if (hasBody(e)) req.push(`array $body`);
    const opt = [...queryParams(e), ...headerParams(e)].map((p) => `?${phpT(p.type)} $${p.ident} = null`);
    return `    /** ${opDoc(e).replace(/\*\//g, "* /")} */
    public function ${e.name}(${[...req, ...opt].join(", ")}): mixed
    {
        return $this->request(${PHP(e.method)}, ${phpPath(e)}, ${phpPairs(queryParams(e))}, ${phpPairs(headerParams(e))}${hasBody(e) ? `, $body, ${e.body?.contentType === "form" ? "true" : "false"}` : ""});
    }`;
  });
  const authHdr =
    ctx.auth === "bearer"
      ? `        $token = $this->token ?? getenv(${PHP(AUTH_ENV.token)});
        if (is_string($token) && $token !== '') {
            $h[] = 'Authorization: Bearer ' . $token;
        }`
      : ctx.auth === "api-key"
        ? `        $key = $this->apiKey ?? getenv(${PHP(AUTH_ENV.key)});
        if (is_string($key) && $key !== '') {
            $h[] = ${PHP(ctx.apiKeyHeader + ": ")} . $key;
        }`
        : ctx.auth === "basic"
          ? `        $user = $this->username ?? getenv(${PHP(AUTH_ENV.user)});
        $pass = $this->password ?? getenv(${PHP(AUTH_ENV.pass)});
        if (is_string($user) && is_string($pass)) {
            $h[] = 'Authorization: Basic ' . base64_encode($user . ':' . $pass);
        }`
          : "";
  const ctorAuth =
    ctx.auth === "bearer"
      ? ",\n        private readonly ?string $token = null"
      : ctx.auth === "api-key"
        ? ",\n        private readonly ?string $apiKey = null"
        : ctx.auth === "basic"
          ? ",\n        private readonly ?string $username = null,\n        private readonly ?string $password = null"
          : "";
  const src = `<?php

declare(strict_types=1);

namespace ${phpNs(ctx.pkg)};

final class ApiException extends \\RuntimeException
{
    public function __construct(public readonly int $status, public readonly string $body)
    {
        parent::__construct('HTTP ' . $status);
    }
}

/** cURL based client (ext-curl). Credentials come from the constructor or environment variables, never from source code. */
final class ${ctx.className}
{
    public function __construct(
        private readonly string $baseUrl = ${PHP(ctx.baseUrl)},
        private readonly float $timeout = 30.0${ctorAuth}
    ) {
    }

    /** @param array<string, scalar|null> $query @param array<string, scalar|null> $headers */
    private function request(string $method, string $path, array $query = [], array $headers = [], mixed $body = null, bool $form = false): mixed
    {
        $query = array_filter(array_map(static fn ($v) => is_bool($v) ? ($v ? 'true' : 'false') : $v, $query), static fn ($v) => $v !== null);
        $url = rtrim($this->baseUrl, '/') . $path . ($query ? '?' . http_build_query($query, '', '&', PHP_QUERY_RFC3986) : '');
        $h = ['Accept: application/json'];
${authHdr}
        foreach ($headers as $name => $value) {
            if ($value !== null) {
                $h[] = $name . ': ' . str_replace(["\\r", "\\n"], '', (string) $value);
            }
        }
        $payload = null;
        if ($form) {
            $payload = http_build_query($body ?? [], '', '&', PHP_QUERY_RFC3986);
            $h[] = 'Content-Type: application/x-www-form-urlencoded';
        } elseif ($body !== null) {
            $payload = json_encode($body, JSON_THROW_ON_ERROR);
            $h[] = 'Content-Type: application/json';
        }
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_TIMEOUT => (int) ceil($this->timeout),
            CURLOPT_HTTPHEADER => $h,
            CURLOPT_NOBODY => $method === 'HEAD',
        ]);
        if ($payload !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
        }
        $text = curl_exec($ch);
        if ($text === false) {
            $err = curl_error($ch);
            curl_close($ch);
            throw new \\RuntimeException('request failed: ' . $err);
        }
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);
        if ($status >= 400) {
            throw new ApiException($status, substr((string) $text, 0, 2000));
        }
        if ($text === '') {
            return null;
        }
        $data = json_decode((string) $text, true);
        return json_last_error() === JSON_ERROR_NONE ? $data : $text;
    }

${ops.join("\n\n")}
}
`;
  return [{ path: `src/${ctx.className}.php`, content: src }];
}

const LARAVEL_RULE: Record<FieldType, string> = {
  string: "string",
  integer: "integer",
  number: "numeric",
  boolean: "boolean",
  array: "array",
  object: "array",
  any: "present",
};

export function laravelServer(ctx: GenCtx): GenFile[] {
  strictRoutes(ctx);
  const ns = "App\\Http\\Controllers";
  const cls = `${P(ctx.resource)}Controller`;
  const routePath = (e: ApiEndpoint): string => identPath(e).replace(/^\//, "");
  const methods = ctx.model.endpoints.map((e) => {
    const args = ["Request $request", ...e.params.filter((p) => p.in === "path").map((p) => `string $${p.ident}`)];
    const lines: string[] = [];
    if (hasBody(e) && e.body?.fields.length) {
      const rules = e.body.fields
        .filter((f) => !/[.*]/.test(f.name))
        .map((f) => `            ${PHP(f.name)} => [${f.required ? "'required'" : "'nullable'"}, '${LARAVEL_RULE[f.type]}']`);
      lines.push(`        $request->validate([\n${rules.join(",\n")}\n        ]);`);
    }
    lines.push(`        // TODO: replace the fixed sample response with real logic.`);
    lines.push(
      e.response && e.status !== 204 && e.method !== "HEAD"
        ? `        return response()->json(json_decode(${PHP(JSON.stringify(e.response.example) ?? "null")}, true), ${e.status});`
        : `        return response()->json(null, ${e.status});`,
    );
    void jsonLit;
    return `    /** ${opDoc(e).replace(/\*\//g, "* /")} */\n    public function ${e.name}(${args.join(", ")}): JsonResponse\n    {\n${lines.join("\n")}\n    }`;
  });
  const controller = `<?php

declare(strict_types=1);

namespace ${ns};

use Illuminate\\Http\\JsonResponse;
use Illuminate\\Http\\Request;

class ${cls} extends Controller
{
${methods.join("\n\n")}
}
`;
  const routeLines = ctx.model.endpoints.map((e) => {
    const target = `[${cls}::class, ${PHP(e.name)}]`;
    return e.method === "HEAD"
      ? `    Route::match(['HEAD'], ${PHP(routePath(e))}, ${target});`
      : `    Route::${e.method.toLowerCase()}(${PHP(routePath(e))}, ${target});`;
  });
  const mw = ctx.auth !== "none";
  const routes = `<?php

use ${ns}\\${cls};
use Illuminate\\Support\\Facades\\Route;

// Loaded under the /api prefix by default (bootstrap/app.php). Alias the middleware as 'api.credential' to protect the group.
Route::${mw ? "middleware('api.credential')->" : ""}group(function () {
${routeLines.join("\n")}
});
`;
  const files: GenFile[] = [
    { path: `app/Http/Controllers/${cls}.php`, content: controller },
    { path: "routes/api.php", content: routes },
  ];
  if (mw) {
    const check =
      ctx.auth === "bearer"
        ? `        $expected = (string) env(${PHP(AUTH_ENV.token)}, '');
        $given = trim(preg_replace('/^Bearer\\s+/i', '', (string) $request->header('Authorization')));`
        : ctx.auth === "api-key"
          ? `        $expected = (string) env(${PHP(AUTH_ENV.key)}, '');
        $given = (string) $request->header(${PHP(ctx.apiKeyHeader)}, '');`
          : `        $expected = 'Basic ' . base64_encode(env(${PHP(AUTH_ENV.user)}, '') . ':' . env(${PHP(AUTH_ENV.pass)}, ''));
        $given = (string) $request->header('Authorization', '');`;
    files.push({
      path: "app/Http/Middleware/EnsureApiCredential.php",
      content: `<?php

declare(strict_types=1);

namespace App\\Http\\Middleware;

use Closure;
use Illuminate\\Http\\Request;

/** Constant-time check of the credential against an environment variable. */
class EnsureApiCredential
{
    public function handle(Request $request, Closure $next)
    {
${check}
        if ($expected === '' || $given === '' || ! hash_equals($expected, $given)) {
            return response()->json(['error' => 'unauthorized'], 401);
        }

        return $next($request);
    }
}
`,
    });
  }
  return files;
}
