/* API Tools: Go, Kotlin, Rust, Ruby, Swift, Dart and Flutter templates. */
import { pick } from "./spec";
import {
  hasBody,
  headerParams,
  ident,
  lit,
  pascal,
  queryParams,
  type ApiEndpoint,
  type ApiField,
  type FieldType,
  type GenCtx,
  type GenFile,
} from "./endpoints";
import { AUTH_ENV, opDoc, planDtos, strictRoutes } from "./gen-util";

const sn = (s: string): string => ident(s, "snake", "param");
const pathParamsOf = (e: ApiEndpoint) => e.params.filter((p) => p.in === "path");
const optParams = (e: ApiEndpoint) => [...queryParams(e), ...headerParams(e)];
const cmt = (e: ApiEndpoint): string => opDoc(e);

/* ------------------------------------------------------------------------------------------- Go */

const GOT: Record<FieldType, string> = {
  string: "string",
  integer: "int64",
  number: "float64",
  boolean: "bool",
  array: "[]any",
  object: "map[string]any",
  any: "any",
};
const goPkg = (ctx: GenCtx, fallback: string): string =>
  ident(ctx.pkg.split(".").pop() ?? fallback, "snake", fallback)
    .replace(/_/g, "")
    .toLowerCase() || fallback;
const GP = (p: ApiEndpoint["params"][number]): string =>
  GOT[p.type === "array" || p.type === "object" || p.type === "any" ? "string" : p.type];

export function goClient(ctx: GenCtx): GenFile[] {
  const L = (s: string): string => lit(s, "go");
  const pkg = goPkg(ctx, "apiclient");
  const ops = ctx.model.endpoints.map((e) => {
    const ps = [
      "ctx context.Context",
      ...pathParamsOf(e).map((p) => `${p.ident} ${GP(p)}`),
      ...(hasBody(e) ? [e.body?.contentType === "form" ? "body map[string]string" : "body any"] : []),
      ...optParams(e).map((p) => `${p.ident} *${GP(p)}`),
    ];
    const path = e.parts.map((p) => ("lit" in p ? L(p.lit) : `url.PathEscape(fmt.Sprint(${p.param.ident}))`)).join(" + ") || '""';
    const lines = [`\tq := url.Values{}`, `\th := map[string]string{}`];
    for (const p of queryParams(e)) lines.push(`\tif ${p.ident} != nil {\n\t\tq.Set(${L(p.name)}, fmt.Sprint(*${p.ident}))\n\t}`);
    for (const p of headerParams(e)) lines.push(`\tif ${p.ident} != nil {\n\t\th[${L(p.name)}] = fmt.Sprint(*${p.ident})\n\t}`);
    lines.push(
      `\treturn c.do(ctx, ${L(e.method)}, ${path}, q, h, ${hasBody(e) ? "body" : "nil"}, ${e.body?.contentType === "form" ? "true" : "false"})`,
    );
    return `// ${cmt(e).replace(/[\r\n]+/g, " ")}\nfunc (c *Client) ${pascal(e.name)}(${ps.join(", ")}) (json.RawMessage, error) {\n${lines.join("\n")}\n}`;
  });
  const auth =
    ctx.auth === "bearer"
      ? `\tif t := os.Getenv(${L(AUTH_ENV.token)}); t != "" {\n\t\treq.Header.Set("Authorization", "Bearer "+t)\n\t}`
      : ctx.auth === "api-key"
        ? `\tif k := os.Getenv(${L(AUTH_ENV.key)}); k != "" {\n\t\treq.Header.Set(${L(ctx.apiKeyHeader)}, k)\n\t}`
        : ctx.auth === "basic"
          ? `\tif u, p := os.Getenv(${L(AUTH_ENV.user)}), os.Getenv(${L(AUTH_ENV.pass)}); u != "" {\n\t\treq.SetBasicAuth(u, p)\n\t}`
          : "";
  const src = `// Package ${pkg} ${pick(["is a generated API client. Credentials come from environment variables, never from source code.", "ជាកម្មវិធីភ្ញៀវ API ដែលបានបង្កើត។ ព័ត៌មានផ្ទៀងផ្ទាត់មកពីអថេរបរិស្ថាន មិនត្រូវដាក់ក្នុងកូដឡើយ។"])}
package ${pkg}

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
${ctx.auth === "none" ? "" : '\t"os"\n'}	"strings"
	"time"
)

const maxResponseBytes = 5 << 20

// Error is returned for every HTTP status >= 400.
type Error struct {
	Status int
	Body   string
}

func (e *Error) Error() string { return fmt.Sprintf("HTTP %d", e.Status) }

// ${pick(["Client talks to", "Client ទាក់ទងទៅ"])} ${L(ctx.model.title).slice(1, -1)}.
type Client struct {
	BaseURL string
	HTTP    *http.Client
}

// ${pick(["NewClient returns a client with a 30 second timeout that never follows redirects silently.", "NewClient ផ្ដល់កម្មវិធីភ្ញៀវដែលកំណត់ពេលរង់ចាំ ៣០ វិនាទី និងមិនតាមការបញ្ជូនបន្តដោយស្វ័យប្រវត្តិ។"])}
func NewClient(baseURL string) *Client {
	if baseURL == "" {
		baseURL = ${L(ctx.baseUrl)}
	}
	return &Client{
		BaseURL: strings.TrimRight(baseURL, "/"),
		HTTP: &http.Client{
			Timeout:       30 * time.Second,
			CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		},
	}
}

func (c *Client) do(ctx context.Context, method, path string, q url.Values, headers map[string]string, body any, form bool) (json.RawMessage, error) {
	u := c.BaseURL + path
	if len(q) > 0 {
		u += "?" + q.Encode()
	}
	var reader io.Reader
	contentType := ""
	switch {
	case form:
		reader = strings.NewReader(url.Values(toValues(body)).Encode())
		contentType = "application/x-www-form-urlencoded"
	case body != nil:
		raw, err := json.Marshal(body)
		if err != nil {
			return nil, err
		}
		reader = bytes.NewReader(raw)
		contentType = "application/json"
	}
	req, err := http.NewRequestWithContext(ctx, method, u, reader)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/json")
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
${auth}
	res, err := c.HTTP.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	data, err := io.ReadAll(io.LimitReader(res.Body, maxResponseBytes))
	if err != nil {
		return nil, err
	}
	if res.StatusCode >= 400 {
		msg := string(data)
		if len(msg) > 2000 {
			msg = msg[:2000]
		}
		return nil, &Error{Status: res.StatusCode, Body: msg}
	}
	if len(data) == 0 {
		return nil, nil
	}
	return json.RawMessage(data), nil
}

func toValues(body any) map[string][]string {
	out := map[string][]string{}
	if m, ok := body.(map[string]string); ok {
		for k, v := range m {
			out[k] = []string{v}
		}
	}
	return out
}

${ops.join("\n\n")}
`;
  return [
    { path: "client.go", content: src },
    { path: "go.mod", content: `module example.com/${pkg}\n\ngo 1.22\n` },
  ];
}

export function goServer(ctx: GenCtx): GenFile[] {
  strictRoutes(ctx);
  const L = (s: string): string => lit(s, "go");
  const pkg = "main";
  const plan = planDtos(ctx.model);
  const safeTag = (n: string): boolean => /^[A-Za-z0-9_.-]+$/.test(n);
  const structs = plan.defs.map((d) => {
    const fields = d.fields
      .filter((f) => safeTag(f.name))
      .map(
        (f) =>
          `\t${pascal(f.ident) || "Field"} ${f.type === "array" && f.itemType && ["string", "integer", "number", "boolean"].includes(f.itemType) ? "[]" + GOT[f.itemType] : GOT[f.type]} \`json:"${f.name}${f.required ? "" : ",omitempty"}"\``,
      );
    return `type ${d.name} struct {\n${fields.join("\n")}\n}`;
  });
  const handlers = ctx.model.endpoints.map((e) => {
    const rq = plan.req.get(e);
    const lines: string[] = [];
    for (const p of pathParamsOf(e))
      lines.push(`\t${p.ident} := r.PathValue(${L(p.ident)})`, `\t_ = ${p.ident} // TODO: use the path parameter`);
    for (const p of queryParams(e)) lines.push(`\t_ = r.URL.Query().Get(${L(p.name)}) // TODO: use the query parameter`);
    if (hasBody(e)) {
      lines.push(
        `\tr.Body = http.MaxBytesReader(w, r.Body, 100<<10)`,
        `\traw, err := io.ReadAll(r.Body)`,
        `\tif err != nil {\n\t\twriteJSON(w, 413, \`{"error":"body too large"}\`)\n\t\treturn\n\t}`,
      );
      if (rq)
        lines.push(
          `\tvar body ${rq.name}`,
          `\tif err := json.Unmarshal(raw, &body); err != nil {\n\t\twriteJSON(w, 400, \`{"error":"invalid JSON"}\`)\n\t\treturn\n\t}`,
          `\t_ = body // TODO: use the request body`,
        );
      else lines.push(`\tif !json.Valid(raw) {\n\t\twriteJSON(w, 400, \`{"error":"invalid JSON"}\`)\n\t\treturn\n\t}`);
      const req = (e.body?.fields ?? []).filter((f) => f.required);
      if (req.length)
        lines.push(
          `\tvar present map[string]json.RawMessage\n\t_ = json.Unmarshal(raw, &present)`,
          `\tfor _, k := range []string{${req.map((f) => L(f.name)).join(", ")}} {\n\t\tif _, ok := present[k]; !ok {\n\t\t\twriteJSON(w, 400, \`{"error":"missing field"}\`)\n\t\t\treturn\n\t\t}\n\t}`,
        );
    }
    lines.push(`\t// TODO: replace the fixed sample response with real logic.`);
    lines.push(
      e.response && e.status !== 204 && e.method !== "HEAD"
        ? `\twriteJSON(w, ${e.status}, ${L(JSON.stringify(e.response.example) ?? "null")})`
        : `\tw.WriteHeader(${e.status})`,
    );
    return `// ${cmt(e).replace(/[\r\n]+/g, " ")}\nfunc ${e.name}(w http.ResponseWriter, r *http.Request) {\n${lines.join("\n")}\n}`;
  });
  const routes = ctx.model.endpoints.map(
    (e) => `\tmux.HandleFunc(${L(`${e.method} ${e.parts.map((p) => ("lit" in p ? p.lit : `{${p.param.ident}}`)).join("")}`)}, ${e.name})`,
  );
  const guard =
    ctx.auth === "none"
      ? ""
      : `
// requireAuth compares the credential with an environment variable in constant time.
func requireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
${
  ctx.auth === "bearer"
    ? `\t\texpected := os.Getenv(${L(AUTH_ENV.token)})\n\t\tgiven := strings.TrimSpace(strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer "))`
    : ctx.auth === "api-key"
      ? `\t\texpected := os.Getenv(${L(AUTH_ENV.key)})\n\t\tgiven := r.Header.Get(${L(ctx.apiKeyHeader)})`
      : `\t\texpected := "Basic " + base64.StdEncoding.EncodeToString([]byte(os.Getenv(${L(AUTH_ENV.user)})+":"+os.Getenv(${L(AUTH_ENV.pass)})))\n\t\tgiven := r.Header.Get("Authorization")`
}
		if expected == "" || subtle.ConstantTimeCompare([]byte(given), []byte(expected)) != 1 {
			writeJSON(w, 401, \`{"error":"unauthorized"}\`)
			return
		}
		next.ServeHTTP(w, r)
	})
}
`;
  const imports = [
    "encoding/json",
    "io",
    "log",
    "net/http",
    ...(ctx.auth === "none" ? [] : ["crypto/subtle", "os", "strings"]),
    ...(ctx.auth === "basic" ? ["encoding/base64"] : []),
  ].sort();
  const src = `package ${pkg}

import (
${imports.map((i) => `\t"${i}"`).join("\n")}
)

${structs.join("\n\n")}

func writeJSON(w http.ResponseWriter, status int, body string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_, _ = w.Write([]byte(body))
}
${guard}
${handlers.join("\n\n")}

func main() {
	mux := http.NewServeMux()
${routes.join("\n")}
	var h http.Handler = mux
${ctx.auth === "none" ? "" : "\th = requireAuth(h)\n"}	srv := &http.Server{Addr: "127.0.0.1:8080", Handler: h}
	log.Fatal(srv.ListenAndServe())
}
`;
  return [
    { path: "main.go", content: src },
    { path: "go.mod", content: "module example.com/api\n\ngo 1.22\n" },
  ];
}

/* ------------------------------------------------------------------------------------------- Kotlin */

const KT: Record<FieldType, string> = {
  string: "String",
  integer: "Long",
  number: "Double",
  boolean: "Boolean",
  array: "String",
  object: "String",
  any: "String",
};

export function kotlinClient(ctx: GenCtx): GenFile[] {
  const L = (s: string): string => lit(s, "kt");
  const ops = ctx.model.endpoints.map((e) => {
    const ps = [
      ...pathParamsOf(e).map((p) => `${p.ident}: ${KT[p.type]}`),
      ...(hasBody(e) ? ["body: String"] : []),
      ...optParams(e).map((p) => `${p.ident}: ${KT[p.type]}? = null`),
    ];
    const path = e.parts.map((p) => ("lit" in p ? L(p.lit) : `enc(${p.param.ident})`)).join(" + ") || '""';
    const q = queryParams(e);
    return `    /** ${cmt(e).replace(/\*\//g, "* /")}${hasBody(e) ? ` (body: ${e.body?.contentType === "form" ? "form-encoded" : "JSON"} text)` : ""} */
    fun ${e.name}(${ps.join(", ")}): String {
        val url = baseUrl + ${path}${q.length ? ` + query(${q.map((p) => `${L(p.name)} to ${p.ident}`).join(", ")})` : ""}
        val b = builder(url)
${headerParams(e)
  .map((p) => `        if (${p.ident} != null) b.header(${L(p.name)}, ${p.ident}.toString())`)
  .join("\n")}
${hasBody(e) ? `        b.header("Content-Type", ${L(e.body?.contentType === "form" ? "application/x-www-form-urlencoded" : "application/json")})\n` : ""}        return send(b.method(${L(e.method)}, ${hasBody(e) ? "HttpRequest.BodyPublishers.ofString(body)" : "HttpRequest.BodyPublishers.noBody()"}).build())
    }`;
  });
  const auth =
    ctx.auth === "bearer"
      ? `        System.getenv(${L(AUTH_ENV.token)})?.takeIf { it.isNotBlank() }?.let { b.header("Authorization", "Bearer " + it) }`
      : ctx.auth === "api-key"
        ? `        System.getenv(${L(AUTH_ENV.key)})?.takeIf { it.isNotBlank() }?.let { b.header(${L(ctx.apiKeyHeader)}, it) }`
        : ctx.auth === "basic"
          ? `        val user = System.getenv(${L(AUTH_ENV.user)})\n        val pass = System.getenv(${L(AUTH_ENV.pass)})\n        if (user != null && pass != null) b.header("Authorization", "Basic " + Base64.getEncoder().encodeToString("$user:$pass".toByteArray()))`
          : "";
  const src = `package ${ctx.pkg}

import java.io.IOException
import java.net.URI
import java.net.URLEncoder
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration
import java.util.Base64

class ApiException(val status: Int, val body: String) : IOException("HTTP $status")

/** java.net.http based client. Credentials come from environment variables, never from source code. */
class ${ctx.className}(
    baseUrl: String = ${L(ctx.baseUrl)},
    private val http: HttpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build(),
) {
    private val baseUrl = baseUrl.trimEnd('/')

    private fun enc(v: Any): String = URLEncoder.encode(v.toString(), Charsets.UTF_8).replace("+", "%20")

    private fun query(vararg pairs: Pair<String, Any?>): String =
        pairs.filter { it.second != null }
            .joinToString("&") { enc(it.first) + "=" + enc(it.second!!) }
            .let { if (it.isEmpty()) "" else "?$it" }

    private fun builder(url: String): HttpRequest.Builder {
        val b = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(30)).header("Accept", "application/json")
${auth}
        return b
    }

    private fun send(req: HttpRequest): String {
        val res = http.send(req, HttpResponse.BodyHandlers.ofString())
        if (res.statusCode() >= 400) throw ApiException(res.statusCode(), res.body().take(2000))
        return res.body()
    }

${ops.join("\n\n")}
}
`;
  return [{ path: `src/main/kotlin/${ctx.pkg.replace(/\./g, "/")}/${ctx.className}.kt`, content: src }];
}

/* ------------------------------------------------------------------------------------------- Rust */

const RT: Record<FieldType, string> = {
  string: "&str",
  integer: "i64",
  number: "f64",
  boolean: "bool",
  array: "&str",
  object: "&str",
  any: "&str",
};

export function rustClient(ctx: GenCtx): GenFile[] {
  const L = (s: string): string => lit(s, "rust");
  const ops = ctx.model.endpoints.map((e) => {
    const rs = (s: string): string => ident(s, "snake", "param");
    const ps = [
      "&self",
      ...pathParamsOf(e).map((p) => `${rs(p.ident)}: ${RT[p.type]}`),
      ...(hasBody(e) ? [e.body?.contentType === "form" ? "body: &[(&str, &str)]" : "body: &Value"] : []),
      ...optParams(e).map((p) => `${rs(p.ident)}: Option<${RT[p.type]}>`),
    ];
    const path = e.parts.map((p) =>
      "lit" in p ? `path.push_str(${L(p.lit)});` : `path.push_str(&urlencoding::encode(&${rs(p.param.ident)}.to_string()));`,
    );
    return `    /// ${cmt(e).replace(/[\r\n]+/g, " ")}
    pub fn ${rs(e.name)}(${ps.join(", ")}) -> Result<Value, ApiError> {
        let mut path = String::new();
${path.map((l) => "        " + l).join("\n")}
        let mut query: Vec<(&str, String)> = Vec::new();
${queryParams(e)
  .map((p) => `        if let Some(v) = ${rs(p.ident)} { query.push((${L(p.name)}, v.to_string())); }`)
  .join("\n")}
        let mut headers: Vec<(&str, String)> = Vec::new();
${headerParams(e)
  .map((p) => `        if let Some(v) = ${rs(p.ident)} { headers.push((${L(p.name)}, v.to_string())); }`)
  .join("\n")}
        self.send(${L(e.method)}, &path, &query, &headers, ${hasBody(e) ? (e.body?.contentType === "form" ? "Body::Form(body)" : "Body::Json(body)") : "Body::None"})
    }`;
  });
  const auth =
    ctx.auth === "bearer"
      ? `        if let Ok(token) = std::env::var(${L(AUTH_ENV.token)}) { req = req.bearer_auth(token); }`
      : ctx.auth === "api-key"
        ? `        if let Ok(key) = std::env::var(${L(AUTH_ENV.key)}) { req = req.header(${L(ctx.apiKeyHeader)}, key); }`
        : ctx.auth === "basic"
          ? `        if let Ok(user) = std::env::var(${L(AUTH_ENV.user)}) { req = req.basic_auth(user, std::env::var(${L(AUTH_ENV.pass)}).ok()); }`
          : "";
  const src = `use reqwest::blocking::Client;
use reqwest::Method;
use serde_json::Value;
use std::fmt;
use std::time::Duration;

#[derive(Debug)]
pub enum ApiError {
    Transport(reqwest::Error),
    Status(u16, String),
}

impl fmt::Display for ApiError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ApiError::Transport(e) => write!(f, "transport error: {e}"),
            ApiError::Status(code, _) => write!(f, "HTTP {code}"),
        }
    }
}

impl std::error::Error for ApiError {}

impl From<reqwest::Error> for ApiError {
    fn from(e: reqwest::Error) -> Self {
        ApiError::Transport(e)
    }
}

enum Body<'a> {
    None,
    Json(&'a Value),
    Form(&'a [(&'a str, &'a str)]),
}

/// Blocking reqwest client. Credentials come from environment variables, never from source code.
pub struct ${ctx.className} {
    base_url: String,
    http: Client,
}

impl ${ctx.className} {
    pub fn new(base_url: Option<&str>) -> Result<Self, ApiError> {
        let http = Client::builder()
            .timeout(Duration::from_secs(30))
            .redirect(reqwest::redirect::Policy::none())
            .build()?;
        Ok(Self { base_url: base_url.unwrap_or(${L(ctx.baseUrl)}).trim_end_matches('/').to_string(), http })
    }

    fn send(&self, method: &str, path: &str, query: &[(&str, String)], headers: &[(&str, String)], body: Body) -> Result<Value, ApiError> {
        let method = Method::from_bytes(method.as_bytes()).expect("static method");
        let mut req = self.http.request(method, format!("{}{}", self.base_url, path)).header("Accept", "application/json");
        if !query.is_empty() {
            req = req.query(query);
        }
${auth}
        for (name, value) in headers {
            req = req.header(*name, value);
        }
        req = match body {
            Body::None => req,
            Body::Json(v) => req.json(v),
            Body::Form(pairs) => req.form(pairs),
        };
        let resp = req.send()?;
        let status = resp.status().as_u16();
        let text = resp.text()?;
        if status >= 400 {
            return Err(ApiError::Status(status, text.chars().take(2000).collect()));
        }
        if text.is_empty() {
            return Ok(Value::Null);
        }
        Ok(serde_json::from_str(&text).unwrap_or(Value::String(text)))
    }

${ops.join("\n\n")}
}
`;
  return [
    { path: "src/lib.rs", content: src },
    {
      path: "Cargo.toml",
      content: `[package]\nname = "api-client"\nversion = "0.1.0"\nedition = "2021"\n\n[dependencies]\nreqwest = { version = "0.12", features = ["blocking", "json"] }\nserde_json = "1"\nurlencoding = "2"\n`,
    },
  ];
}

/* ------------------------------------------------------------------------------------------- Ruby */

export function rubyClient(ctx: GenCtx): GenFile[] {
  const L = (s: string): string => lit(s, "ruby");
  const ops = ctx.model.endpoints.map((e) => {
    const ps = [
      ...pathParamsOf(e).map((p) => sn(p.ident)),
      ...(hasBody(e) ? ["body"] : []),
      ...optParams(e).map((p) => `${sn(p.ident)}: nil`),
    ];
    const path = e.parts.map((p) => ("lit" in p ? L(p.lit) : `enc(${sn(p.param.ident)})`)).join(" + ") || "''";
    const hash = (xs: { name: string; ident: string }[]): string => `{ ${xs.map((p) => `${L(p.name)} => ${sn(p.ident)}`).join(", ")} }`;
    return `  # ${cmt(e).replace(/[\r\n]+/g, " ")}\n  def ${sn(e.name)}(${ps.join(", ")})\n    request(${L(e.method)}, ${path}, query: ${hash(queryParams(e))}, headers: ${hash(headerParams(e))}${hasBody(e) ? `, body: body${e.body?.contentType === "form" ? ", form: true" : ""}` : ""})\n  end`;
  });
  const auth =
    ctx.auth === "bearer"
      ? `    token = @token || ENV[${L(AUTH_ENV.token)}]\n    req['Authorization'] = "Bearer #{token}" if token && !token.empty?`
      : ctx.auth === "api-key"
        ? `    key = @api_key || ENV[${L(AUTH_ENV.key)}]\n    req[${L(ctx.apiKeyHeader)}] = key if key && !key.empty?`
        : ctx.auth === "basic"
          ? `    user = @username || ENV[${L(AUTH_ENV.user)}]\n    pass = @password || ENV[${L(AUTH_ENV.pass)}]\n    req.basic_auth(user, pass) if user && pass`
          : "";
  const kw =
    ctx.auth === "bearer"
      ? ", token: nil"
      : ctx.auth === "api-key"
        ? ", api_key: nil"
        : ctx.auth === "basic"
          ? ", username: nil, password: nil"
          : "";
  const assign =
    ctx.auth === "bearer"
      ? "    @token = token\n"
      : ctx.auth === "api-key"
        ? "    @api_key = api_key\n"
        : ctx.auth === "basic"
          ? "    @username = username\n    @password = password\n"
          : "";
  const src = `# frozen_string_literal: true

require 'json'
require 'net/http'
require 'uri'

# Net::HTTP based client. Credentials come from keyword arguments or environment variables, never from source code.
class ${ctx.className}
  class ApiError < StandardError
    attr_reader :status, :body

    def initialize(status, body)
      super("HTTP #{status}")
      @status = status
      @body = body
    end
  end

  def initialize(base_url: ${L(ctx.baseUrl)}, timeout: 30${kw})
    @base_url = base_url.chomp('/')
    @timeout = timeout
${assign}  end

${ops.join("\n\n")}

  private

  def enc(value)
    URI.encode_www_form_component(value.to_s).gsub('+', '%20')
  end

  def request(method, path, query: {}, headers: {}, body: nil, form: false)
    uri = URI.parse(@base_url + path)
    query = query.compact
    uri.query = URI.encode_www_form(query.transform_values(&:to_s)) unless query.empty?
    req = Net::HTTP.const_get(method.capitalize).new(uri)
    req['Accept'] = 'application/json'
${auth}
    headers.compact.each { |k, v| req[k] = v.to_s.delete("\\r\\n") }
    if form
      req.set_form_data(body)
    elsif !body.nil?
      req['Content-Type'] = 'application/json'
      req.body = JSON.generate(body)
    end
    res = Net::HTTP.start(uri.host, uri.port, use_ssl: uri.scheme == 'https', open_timeout: @timeout, read_timeout: @timeout) { |http| http.request(req) }
    raise ApiError.new(res.code.to_i, res.body.to_s[0, 2000]) if res.code.to_i >= 400
    return nil if res.body.nil? || res.body.empty?

    begin
      JSON.parse(res.body)
    rescue JSON::ParserError
      res.body
    end
  end
end
`;
  return [{ path: `lib/${sn(ctx.className)}.rb`, content: src }];
}

/* ------------------------------------------------------------------------------------------- Swift */

const SW: Record<FieldType, string> = {
  string: "String",
  integer: "Int",
  number: "Double",
  boolean: "Bool",
  array: "String",
  object: "String",
  any: "String",
};

export function swiftClient(ctx: GenCtx): GenFile[] {
  const L = (s: string): string => lit(s, "swift");
  const ops = ctx.model.endpoints.map((e) => {
    const ps = [
      ...pathParamsOf(e).map((p) => `${p.ident}: ${SW[p.type]}`),
      ...(hasBody(e) ? [`body: ${e.body?.contentType === "form" ? "[String: String]" : "Any"}`] : []),
      ...optParams(e).map((p) => `${p.ident}: ${SW[p.type]}? = nil`),
    ];
    const path = e.parts.map((p) => ("lit" in p ? L(p.lit) : `enc(String(describing: ${p.param.ident}))`)).join(" + ") || '""';
    const items = queryParams(e).map((p) => `(${L(p.name)}, ${p.ident}.map { String(describing: $0) })`);
    const hdrs = headerParams(e).map((p) => `(${L(p.name)}, ${p.ident}.map { String(describing: $0) })`);
    return `    /// ${cmt(e).replace(/[\r\n]+/g, " ")}
    public func ${e.name}(${ps.join(", ")}) async throws -> Data {
        try await send(${L(e.method)}, ${path}, query: [${items.join(", ")}], headers: [${hdrs.join(", ")}]${hasBody(e) ? `, body: ${e.body?.contentType === "form" ? ".form(body)" : ".json(body)"}` : ""})
    }`;
  });
  const env = (n: string): string => `ProcessInfo.processInfo.environment[${L(n)}]`;
  const auth =
    ctx.auth === "bearer"
      ? `        if let token = ${env(AUTH_ENV.token)}, !token.isEmpty { req.setValue("Bearer " + token, forHTTPHeaderField: "Authorization") }`
      : ctx.auth === "api-key"
        ? `        if let key = ${env(AUTH_ENV.key)}, !key.isEmpty { req.setValue(key, forHTTPHeaderField: ${L(ctx.apiKeyHeader)}) }`
        : ctx.auth === "basic"
          ? `        if let user = ${env(AUTH_ENV.user)}, let pass = ${env(AUTH_ENV.pass)} {\n            req.setValue("Basic " + Data((user + ":" + pass).utf8).base64EncodedString(), forHTTPHeaderField: "Authorization")\n        }`
          : "";
  const src = `import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

public struct ApiError: Error {
    public let status: Int
    public let body: String
}

/// URLSession based client. Credentials come from environment variables, never from source code.
public final class ${ctx.className} {
    private let baseURL: String
    private let session: URLSession

    public init(baseURL: String = ${L(ctx.baseUrl)}, session: URLSession = .shared) {
        self.baseURL = baseURL.hasSuffix("/") ? String(baseURL.dropLast()) : baseURL
        self.session = session
    }

    private enum Body {
        case json(Any)
        case form([String: String])
    }

    private func enc(_ value: String) -> String {
        var allowed = CharacterSet.alphanumerics
        allowed.insert(charactersIn: "-._~")
        return value.addingPercentEncoding(withAllowedCharacters: allowed) ?? ""
    }

    private func send(_ method: String, _ path: String, query: [(String, String?)], headers: [(String, String?)], body: Body? = nil) async throws -> Data {
        guard var components = URLComponents(string: baseURL + path) else { throw ApiError(status: 0, body: "invalid URL") }
        let items = query.compactMap { pair in pair.1.map { URLQueryItem(name: pair.0, value: $0) } }
        if !items.isEmpty { components.queryItems = items }
        guard let url = components.url else { throw ApiError(status: 0, body: "invalid URL") }
        var req = URLRequest(url: url, timeoutInterval: 30)
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Accept")
${auth}
        for (name, value) in headers { if let value { req.setValue(value.replacingOccurrences(of: "\\n", with: ""), forHTTPHeaderField: name) } }
        switch body {
        case .json(let value)?:
            req.httpBody = try JSONSerialization.data(withJSONObject: value, options: [.fragmentsAllowed])
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        case .form(let fields)?:
            var form = URLComponents()
            form.queryItems = fields.map { URLQueryItem(name: $0.key, value: $0.value) }
            req.httpBody = Data((form.percentEncodedQuery ?? "").utf8)
            req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        case nil:
            break
        }
        let (data, response) = try await session.data(for: req)
        if let http = response as? HTTPURLResponse, http.statusCode >= 400 {
            throw ApiError(status: http.statusCode, body: String(decoding: data.prefix(2000), as: UTF8.self))
        }
        return data
    }

${ops.join("\n\n")}
}
`;
  return [{ path: `Sources/${ctx.className}.swift`, content: src }];
}

/* ------------------------------------------------------------------------------------------- Dart / Flutter */

const DT: Record<FieldType, string> = {
  string: "String",
  integer: "int",
  number: "double",
  boolean: "bool",
  array: "String",
  object: "String",
  any: "String",
};
const DTF: Record<FieldType, string> = {
  string: "String",
  integer: "int",
  number: "double",
  boolean: "bool",
  array: "List<dynamic>",
  object: "Map<String, dynamic>",
  any: "dynamic",
};

function dartFrom(f: ApiField, src: string): string {
  const n = f.required ? "" : "?";
  switch (f.type) {
    case "string":
      return `${src} as String${n}`;
    case "integer":
      return `(${src} as num${n})${n}.toInt()`;
    case "number":
      return `(${src} as num${n})${n}.toDouble()`;
    case "boolean":
      return `${src} as bool${n}`;
    case "array":
      return f.required ? `List<dynamic>.from(${src} as List)` : `${src} == null ? null : List<dynamic>.from(${src} as List)`;
    case "object":
      return f.required ? `Map<String, dynamic>.from(${src} as Map)` : `${src} == null ? null : Map<String, dynamic>.from(${src} as Map)`;
    default:
      return src;
  }
}

function dartOps(ctx: GenCtx, typed: boolean): string[] {
  const L = (s: string): string => lit(s, "dart");
  const plan = planDtos(ctx.model);
  return ctx.model.endpoints.map((e) => {
    const rs = plan.res.get(e);
    const rq = plan.req.get(e);
    const req = [
      ...pathParamsOf(e).map((p) => `${DT[p.type]} ${p.ident}`),
      ...(hasBody(e)
        ? [typed && rq ? `${rq.name} body` : e.body?.contentType === "form" ? "Map<String, String> body" : "Object? body"]
        : []),
    ];
    const opt = optParams(e).map((p) => `${DT[p.type]}? ${p.ident}`);
    const path = e.parts.map((p) => ("lit" in p ? L(p.lit) : `Uri.encodeComponent(${p.param.ident}.toString())`)).join(" + ") || "''";
    const ret = typed && rs ? (rs.array ? `List<${rs.dto.name}>` : rs.dto.name) : "dynamic";
    const conv =
      typed && rs
        ? rs.array
          ? `(data as List).map((x) => ${rs.dto.name}.fromJson(Map<String, dynamic>.from(x as Map))).toList()`
          : `${rs.dto.name}.fromJson(Map<String, dynamic>.from(data as Map))`
        : "data";
    const bodyArg = hasBody(e) ? (e.body?.contentType === "form" ? "form: body" : typed && rq ? "body: body.toJson()" : "body: body") : "";
    const args = [
      `${L(e.method)}`,
      path,
      `query: {${queryParams(e)
        .map((p) => `${L(p.name)}: ${p.ident}`)
        .join(", ")}}`,
      `headers: {${headerParams(e)
        .map((p) => `${L(p.name)}: ${p.ident}`)
        .join(", ")}}`,
      bodyArg,
    ].filter(Boolean);
    const sig = [req.join(", "), opt.length ? `{${opt.join(", ")}}` : ""].filter(Boolean).join(", ");
    return `  /// ${cmt(e).replace(/[\r\n]+/g, " ")}\n  Future<${ret}> ${e.name}(${sig}) async {\n    final data = await _request(${args.join(", ")});\n    return ${typed && rs ? conv : "data"};\n  }`;
  });
}

const DART_CORE = (ctx: GenCtx, flutter: boolean): string => {
  const L = (s: string): string => lit(s, "dart");
  const envRead = (n: string): string => (flutter ? `const String.fromEnvironment(${L(n)})` : `Platform.environment[${L(n)}] ?? ''`);
  const auth =
    ctx.auth === "bearer"
      ? `    final token = ${envRead(AUTH_ENV.token)};\n    if (token.isNotEmpty) req.headers['Authorization'] = 'Bearer $token';`
      : ctx.auth === "api-key"
        ? `    final key = ${envRead(AUTH_ENV.key)};\n    if (key.isNotEmpty) req.headers[${L(ctx.apiKeyHeader)}] = key;`
        : ctx.auth === "basic"
          ? `    final user = ${envRead(AUTH_ENV.user)};\n    final pass = ${envRead(AUTH_ENV.pass)};\n    if (user.isNotEmpty) req.headers['Authorization'] = 'Basic \${base64Encode(utf8.encode('$user:$pass'))}';`
          : "";
  return `  final String baseUrl;
  final http.Client _http;

  ${ctx.className}({String baseUrl = ${L(ctx.baseUrl)}, http.Client? client})
      : baseUrl = baseUrl.endsWith('/') ? baseUrl.substring(0, baseUrl.length - 1) : baseUrl,
        _http = client ?? http.Client();

  Future<dynamic> _request(String method, String path,
      {Map<String, Object?> query = const {}, Map<String, Object?> headers = const {}, Object? body, Map<String, String>? form}) async {
    final params = <String, String>{
      for (final e in query.entries) if (e.value != null) e.key: e.value.toString(),
    };
    var uri = Uri.parse(baseUrl + path);
    if (params.isNotEmpty) uri = uri.replace(queryParameters: params);
    final req = http.Request(method, uri)..headers['Accept'] = 'application/json';
${auth}
    headers.forEach((k, v) {
      if (v != null) req.headers[k] = v.toString().replaceAll(RegExp(r'[\\r\\n]'), '');
    });
    if (form != null) {
      req.bodyFields = form;
    } else if (body != null) {
      req.headers['Content-Type'] = 'application/json';
      req.body = jsonEncode(body);
    }
    final res = await http.Response.fromStream(await _http.send(req).timeout(const Duration(seconds: 30)));
    if (res.statusCode >= 400) {
      throw ApiException(res.statusCode, res.body.length > 2000 ? res.body.substring(0, 2000) : res.body);
    }
    if (res.body.isEmpty) return null;
    try {
      return jsonDecode(res.body);
    } on FormatException {
      return res.body;
    }
  }

  void close() => _http.close();`;
};

const DART_ERR = `class ApiException implements Exception {
  final int status;
  final String body;
  ApiException(this.status, this.body);

  @override
  String toString() => 'ApiException(HTTP $status)';
}`;

export function dartClient(ctx: GenCtx): GenFile[] {
  const src = `import 'dart:convert';
import 'dart:io' show Platform;

import 'package:http/http.dart' as http;

${DART_ERR}

/// package:http client. Credentials come from environment variables, never from source code.
class ${ctx.className} {
${DART_CORE(ctx, false)}

${dartOps(ctx, false).join("\n\n")}
}
`;
  return [
    { path: `lib/${sn(ctx.className)}.dart`, content: src.replace(/'Basic \\\$\{/g, "'Basic ${") },
    { path: "pubspec.yaml", content: `name: api_client\nenvironment:\n  sdk: ">=3.0.0 <4.0.0"\ndependencies:\n  http: ^1.2.0\n` },
  ];
}

export function flutterService(ctx: GenCtx): GenFile[] {
  const plan = planDtos(ctx.model);
  const L = (s: string): string => lit(s, "dart");
  const models = plan.defs.map((d) => {
    const fields = d.fields.map((f) => `  final ${DTF[f.type]}${f.required || f.type === "any" ? "" : "?"} ${f.ident};`);
    const ctor = d.fields.map((f) => `    ${f.required ? "required " : ""}this.${f.ident},`);
    const from = d.fields.map((f) => `      ${f.ident}: ${dartFrom(f, `j[${L(f.name)}]`)},`);
    const to = d.fields.map((f) => `        ${L(f.name)}: ${f.ident},`);
    return `class ${d.name} {\n${fields.join("\n")}\n\n  const ${d.name}({\n${ctor.join("\n")}\n  });\n\n  factory ${d.name}.fromJson(Map<String, dynamic> j) => ${d.name}(\n${from.join("\n")}\n  );\n\n  Map<String, dynamic> toJson() => {\n${to.join("\n")}\n      };\n}`;
  });
  const src = `import 'dart:convert';

import 'package:http/http.dart' as http;

${DART_ERR}

${models.join("\n\n")}${models.length ? "\n\n" : ""}/// Service for Flutter apps. ${ctx.auth === "none" ? "No credentials are needed." : "Pass secrets with --dart-define (see the environment variable names above), never commit them, or use flutter_secure_storage."}
class ${ctx.className} {
${DART_CORE(ctx, true)}

${dartOps(ctx, true).join("\n\n")}
}
`;
  return [
    { path: `lib/services/${sn(ctx.className)}.dart`, content: src.replace(/'Basic \\\$\{/g, "'Basic ${") },
    {
      path: "pubspec.yaml",
      content: `name: api_service\nenvironment:\n  sdk: ">=3.0.0 <4.0.0"\ndependencies:\n  flutter:\n    sdk: flutter\n  http: ^1.2.0\n`,
    },
  ];
}
