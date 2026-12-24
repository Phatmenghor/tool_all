/* API Tools: Java and Spring templates (HttpClient, RestClient, WebClient, RestTemplate, OpenFeign, REST / CRUD / controller / DTO). */
import {
  hasBody,
  headerParams,
  lit,
  pascal,
  ident,
  queryParams,
  type ApiEndpoint,
  type ApiField,
  type FieldType,
  type GenCtx,
  type GenFile,
} from "./endpoints";
import { AUTH_ENV, identPath, opDoc, pkgPath, planDtos, type DtoDef } from "./gen-util";

const JT: Record<FieldType, string> = {
  string: "String",
  integer: "Long",
  number: "Double",
  boolean: "Boolean",
  array: "List<Object>",
  object: "Map<String, Object>",
  any: "Object",
};
const SIMPLE: FieldType[] = ["string", "integer", "number", "boolean"];
export const jt = (f: { type: FieldType; itemType?: FieldType }): string =>
  f.type === "array" && f.itemType && SIMPLE.includes(f.itemType) ? `List<${JT[f.itemType]}>` : JT[f.type];
const pjt = (t: FieldType): string => (t === "array" || t === "object" || t === "any" ? "String" : JT[t]);
const L = (s: string): string => lit(s, "java");
const javaFile = (ctx: GenCtx, name: string, src: string): GenFile => ({
  path: `src/main/java/${pkgPath(ctx.pkg)}/${name}.java`,
  content: src,
});

/** Auth header statements; `hdr(name, valueExpr)` produces the framework specific call. */
function authLines(ctx: GenCtx, hdr: (name: string, v: string) => string): string[] {
  switch (ctx.auth) {
    case "bearer":
      return [
        `String token = System.getenv("${AUTH_ENV.token}");`,
        `if (token != null && !token.isBlank()) { ${hdr('"Authorization"', '"Bearer " + token')} }`,
      ];
    case "api-key":
      return [
        `String apiKey = System.getenv("${AUTH_ENV.key}");`,
        `if (apiKey != null && !apiKey.isBlank()) { ${hdr(L(ctx.apiKeyHeader), "apiKey")} }`,
      ];
    case "basic":
      return [
        `String user = System.getenv("${AUTH_ENV.user}");`,
        `String pass = System.getenv("${AUTH_ENV.pass}");`,
        `if (user != null && pass != null) { ${hdr('"Authorization"', '"Basic " + java.util.Base64.getEncoder().encodeToString((user + ":" + pass).getBytes(java.nio.charset.StandardCharsets.UTF_8))')} }`,
      ];
    default:
      return [];
  }
}

const contentType = (e: ApiEndpoint): string => (e.body?.contentType === "form" ? "application/x-www-form-urlencoded" : "application/json");
const bodyText = (e: ApiEndpoint): string => (e.body?.contentType === "form" ? "form-encoded String" : "JSON String");

function javaParams(e: ApiEndpoint, withBody: boolean, bodyType = "String"): string {
  const ps = [...e.params.filter((p) => p.in === "path"), ...e.params.filter((p) => p.in !== "path")].map(
    (p) => `${pjt(p.type)} ${p.ident}`,
  );
  if (withBody && hasBody(e)) ps.push(`${bodyType} body`);
  return ps.join(", ");
}

/* ------------------------------------------------------------------------------------------- Java HttpClient */

export function javaClient(ctx: GenCtx): GenFile[] {
  const ops = ctx.model.endpoints.map((e) => {
    const path = e.parts.map((p) => ("lit" in p ? L(p.lit) : `enc(${p.param.ident})`)).join(" + ") || '""';
    const q = queryParams(e);
    const url = `baseUrl + ${path}` + (q.length ? ` + query(${q.map((p) => `${L(p.name)}, ${p.ident}`).join(", ")})` : "");
    const hdrs = headerParams(e).map((p) => `if (${p.ident} != null) { b.header(${L(p.name)}, String.valueOf(${p.ident})); }`);
    const pub = hasBody(e) ? `HttpRequest.BodyPublishers.ofString(body, StandardCharsets.UTF_8)` : `HttpRequest.BodyPublishers.noBody()`;
    return [
      `    /** ${opDoc(e)}${hasBody(e) ? ` (body: ${bodyText(e)})` : ""}. Returns the response body. */`,
      `    public String ${e.name}(${javaParams(e, true)}) throws IOException, InterruptedException {`,
      `        HttpRequest.Builder b = request(${url});`,
      ...hdrs.map((h) => "        " + h),
      ...(hasBody(e) ? [`        b.header("Content-Type", ${L(contentType(e))});`] : []),
      `        return send(b.method(${L(e.method)}, ${pub}).build());`,
      `    }`,
    ].join("\n");
  });
  const src = `package ${ctx.pkg};

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/** Plain java.net.http client (Java 11+). Secrets come from environment variables, never from source code. */
public final class ${ctx.className} {
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final String baseUrl;

    public ${ctx.className}() {
        this(${L(ctx.baseUrl)});
    }

    public ${ctx.className}(String baseUrl) {
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
    }

    private static String enc(Object v) {
        return URLEncoder.encode(String.valueOf(v), StandardCharsets.UTF_8).replace("+", "%20");
    }

    /** Builds "?a=1&b=2" from name/value pairs, skipping null values. */
    private static String query(Object... kv) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i + 1 < kv.length; i += 2) {
            if (kv[i + 1] == null) continue;
            sb.append(sb.length() == 0 ? '?' : '&').append(enc(kv[i])).append('=').append(enc(kv[i + 1]));
        }
        return sb.toString();
    }

    private HttpRequest.Builder request(String url) {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(30)).header("Accept", "application/json");
${authLines(ctx, (n, v) => `b.header(${n}, ${v});`)
  .map((l) => "        " + l)
  .join("\n")}
        return b;
    }

    private String send(HttpRequest req) throws IOException, InterruptedException {
        HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (res.statusCode() >= 400) {
            throw new IOException("HTTP " + res.statusCode() + " for " + req.method() + " " + req.uri().getPath());
        }
        return res.body();
    }

${ops.join("\n\n")}
}
`;
  return [javaFile(ctx, ctx.className, src)];
}

/* ------------------------------------------------------------------------------------------- Spring clients */

function springPathCall(e: ApiEndpoint): { tmpl: string; args: string } {
  return { tmpl: identPath(e), args: e.parts.flatMap((p) => ("param" in p ? [p.param.ident] : [])).join(", ") };
}
const queryChain = (e: ApiEndpoint): string =>
  queryParams(e)
    .map((p) => `.queryParamIfPresent(${L(p.name)}, java.util.Optional.ofNullable(${p.ident}))`)
    .join("");
const isBodiless = (e: ApiEndpoint): boolean => e.method === "HEAD" || e.method === "OPTIONS";
const RET = (e: ApiEndpoint, kind: "sync" | "mono"): string =>
  isBodiless(e)
    ? kind === "mono"
      ? "Mono<ResponseEntity<Void>>"
      : "ResponseEntity<Void>"
    : kind === "mono"
      ? "Mono<JsonNode>"
      : "JsonNode";
const springHeaders = (e: ApiEndpoint, ind0: string): string =>
  headerParams(e).length
    ? `\n${ind0}.headers(h -> {\n${headerParams(e)
        .map((p) => `${ind0}    if (${p.ident} != null) { h.add(${L(p.name)}, String.valueOf(${p.ident})); }`)
        .join("\n")}\n${ind0}})`
    : "";

export function springRestClient(ctx: GenCtx): GenFile[] {
  const ops = ctx.model.endpoints.map((e) => {
    const { tmpl, args } = springPathCall(e);
    const ret = RET(e, "sync");
    const call = `rest.method(HttpMethod.valueOf(${L(e.method)}))
        .uri(uri -> uri.path(${L(tmpl)})${queryChain(e)}.build(${args}))${springHeaders(e, "        ")}${hasBody(e) ? `\n        .contentType(MediaType.parseMediaType(${L(contentType(e))}))\n        .body(body)` : ""}
        .retrieve()
        .${isBodiless(e) ? "toBodilessEntity()" : "body(JsonNode.class)"}`;
    return `    /** ${opDoc(e)}. */\n    public ${ret} ${e.name}(${javaParams(e, true, "Object")}) {\n        return ${call};\n    }`;
  });
  const src = `package ${ctx.pkg};

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/** Spring Framework 6.1+ RestClient. Set api.base-url in application.properties; secrets come from environment variables. */
@Component
public class ${ctx.className} {
    private final RestClient rest;

    public ${ctx.className}(RestClient.Builder builder, @Value("\${api.base-url}") String baseUrl) {
        this.rest = builder.baseUrl(baseUrl)
            .defaultHeaders(h -> {
${authLines(ctx, (n, v) => `h.add(${n}, ${v});`)
  .map((l) => "                " + l)
  .join("\n")}
            })
            .build();
    }

${ops.join("\n\n")}
}
`;
  return [javaFile(ctx, ctx.className, src), propsFile(ctx)];
}

const propsFile = (ctx: GenCtx): GenFile => ({
  path: "src/main/resources/application.properties",
  content: `api.base-url=${ctx.baseUrl}\n`,
});

export function springWebClient(ctx: GenCtx): GenFile[] {
  const ops = ctx.model.endpoints.map((e) => {
    const { tmpl, args } = springPathCall(e);
    const call = `web.method(HttpMethod.valueOf(${L(e.method)}))
        .uri(uri -> uri.path(${L(tmpl)})${queryChain(e)}.build(${args}))${springHeaders(e, "        ")}${hasBody(e) ? `\n        .contentType(MediaType.parseMediaType(${L(contentType(e))}))\n        .bodyValue(body)` : ""}
        .retrieve()
        .${isBodiless(e) ? "toBodilessEntity()" : "bodyToMono(JsonNode.class)"}`;
    return `    /** ${opDoc(e)}. */\n    public ${RET(e, "mono")} ${e.name}(${javaParams(e, true, "Object")}) {\n        return ${call};\n    }`;
  });
  const src = `package ${ctx.pkg};

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

/** Reactive Spring WebClient (spring-boot-starter-webflux). Every call returns a Mono; nothing is sent until you subscribe. */
@Component
public class ${ctx.className} {
    private final WebClient web;

    public ${ctx.className}(WebClient.Builder builder, @Value("\${api.base-url}") String baseUrl) {
        this.web = builder.baseUrl(baseUrl)
            .defaultHeaders(h -> {
${authLines(ctx, (n, v) => `h.add(${n}, ${v});`)
  .map((l) => "                " + l)
  .join("\n")}
            })
            .build();
    }

${ops.join("\n\n")}
}
`;
  return [javaFile(ctx, ctx.className, src), propsFile(ctx)];
}

export function springRestTemplate(ctx: GenCtx): GenFile[] {
  const ops = ctx.model.endpoints.map((e) => {
    const { tmpl, args } = springPathCall(e);
    const ret = isBodiless(e) ? "ResponseEntity<Void>" : "JsonNode";
    const hdrs = headerParams(e).map((p) => `        if (${p.ident} != null) { headers.add(${L(p.name)}, String.valueOf(${p.ident})); }`);
    const lines = [
      `        UriComponentsBuilder ub = UriComponentsBuilder.fromUriString(baseUrl).path(${L(tmpl)});`,
      ...queryParams(e).map((p) => `        ub.queryParamIfPresent(${L(p.name)}, java.util.Optional.ofNullable(${p.ident}));`),
      `        HttpHeaders headers = headers();`,
      ...(hasBody(e) ? [`        headers.setContentType(MediaType.parseMediaType(${L(contentType(e))}));`] : []),
      ...hdrs,
      `        URI uri = ub.buildAndExpand(${args}).encode().toUri();`,
      `        HttpEntity<Object> entity = new HttpEntity<>(${hasBody(e) ? "body, " : ""}headers);`,
      isBodiless(e)
        ? `        return rest.exchange(uri, HttpMethod.valueOf(${L(e.method)}), entity, Void.class);`
        : `        return rest.exchange(uri, HttpMethod.valueOf(${L(e.method)}), entity, JsonNode.class).getBody();`,
    ];
    return `    /** ${opDoc(e)}. */\n    public ${ret} ${e.name}(${javaParams(e, true, "Object")}) {\n${lines.join("\n")}\n    }`;
  });
  const src = `package ${ctx.pkg};

import com.fasterxml.jackson.databind.JsonNode;
import java.net.URI;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

/** RestTemplate client (maintenance mode since Spring 6.1: prefer RestClient for new code). */
@Component
public class ${ctx.className} {
    private final RestTemplate rest;
    private final String baseUrl;

    public ${ctx.className}(RestTemplateBuilder builder, @Value("\${api.base-url}") String baseUrl) {
        this.rest = builder.build();
        this.baseUrl = baseUrl;
    }

    private HttpHeaders headers() {
        HttpHeaders headers = new HttpHeaders();
        headers.add("Accept", "application/json");
${authLines(ctx, (n, v) => `headers.add(${n}, ${v});`)
  .map((l) => "        " + l)
  .join("\n")}
        return headers;
    }

${ops.join("\n\n")}
}
`.replace(
    "import org.springframework.http.ResponseEntity;",
    "import org.springframework.boot.web.client.RestTemplateBuilder;\nimport org.springframework.http.ResponseEntity;",
  );
  return [javaFile(ctx, ctx.className, src), propsFile(ctx)];
}

const MAPPING: Record<string, string> = {
  GET: "GetMapping",
  POST: "PostMapping",
  PUT: "PutMapping",
  PATCH: "PatchMapping",
  DELETE: "DeleteMapping",
};
const mappingAnn = (e: ApiEndpoint, path: string, extra = ""): string =>
  MAPPING[e.method]
    ? `@${MAPPING[e.method]}(value = ${L(path)}${extra})`
    : `@RequestMapping(method = RequestMethod.${e.method}, value = ${L(path)}${extra})`;

export function springFeign(ctx: GenCtx): GenFile[] {
  const ops = ctx.model.endpoints.map((e) => {
    const ps = [
      ...e.params.filter((p) => p.in === "path").map((p) => `@PathVariable(${L(p.ident)}) ${pjt(p.type)} ${p.ident}`),
      ...queryParams(e).map((p) => `@RequestParam(name = ${L(p.name)}, required = false) ${pjt(p.type)} ${p.ident}`),
      ...headerParams(e).map((p) => `@RequestHeader(name = ${L(p.name)}, required = false) ${pjt(p.type)} ${p.ident}`),
    ];
    if (hasBody(e)) ps.push("@RequestBody Object body");
    return `    /** ${opDoc(e)}. */\n    ${mappingAnn(e, identPath(e), hasBody(e) ? `, consumes = ${L(contentType(e))}` : "")}\n    ${isBodiless(e) ? "ResponseEntity<Void>" : "JsonNode"} ${e.name}(${ps.join(", ")});`;
  });
  const cfg = ctx.auth !== "none";
  const iface = `package ${ctx.pkg};

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** Declarative OpenFeign client (spring-cloud-starter-openfeign). Enable it with @EnableFeignClients on your application class. */
@FeignClient(name = ${L(ident(ctx.className, "kebab", "api-client"))}, url = "\${api.base-url}"${cfg ? `, configuration = ${ctx.className}Config.class` : ""})
public interface ${ctx.className} {

${ops.join("\n\n")}
}
`;
  const files = [javaFile(ctx, ctx.className, iface), propsFile(ctx)];
  if (cfg) {
    files.push(
      javaFile(
        ctx,
        `${ctx.className}Config`,
        `package ${ctx.pkg};

import feign.RequestInterceptor;
import org.springframework.context.annotation.Bean;

/** Adds the credentials from environment variables to every request. Not annotated with @Configuration on purpose (Feign scopes it per client). */
public class ${ctx.className}Config {
    @Bean
    public RequestInterceptor authInterceptor() {
        return template -> {
${authLines(ctx, (n, v) => `template.header(${n}, ${v});`)
  .map((l) => "            " + l)
  .join("\n")}
        };
    }
}
`,
      ),
    );
  }
  return files;
}

/* ------------------------------------------------------------------------------------------- Spring server side */

function javaValue(f: ApiField, v: unknown): string {
  switch (f.type) {
    case "string":
      return L(typeof v === "string" ? v : "string");
    case "integer":
      return `${typeof v === "number" && Number.isSafeInteger(v) ? v : 0}L`;
    case "number": {
      const n = typeof v === "number" && Number.isFinite(v) ? v : 0;
      return Number.isInteger(n) ? `${n}.0` : String(n);
    }
    case "boolean":
      return v === false ? "false" : "true";
    case "array":
      return "List.of()";
    case "object":
      return "Map.of()";
    default:
      return "null";
  }
}
const sampleOf = (d: DtoDef): string => {
  const ex = d.example && typeof d.example === "object" ? (d.example as Record<string, unknown>) : {};
  return `new ${d.name}(${d.fields.map((f) => javaValue(f, ex[f.name])).join(", ")})`;
};

function recordSrc(d: DtoDef, pkg: string): string {
  const comps = d.fields.map((f) => {
    const ann = [`@JsonProperty(${L(f.name)})`];
    if (f.required) ann.push(f.type === "string" ? "@NotBlank" : "@NotNull");
    return `        ${ann.join(" ")} ${jt(f)} ${f.ident}`;
  });
  return `package ${pkg};

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.Map;

public record ${d.name}(
${comps.join(",\n")}
) {}
`;
}

export function springDtos(ctx: GenCtx): GenFile[] {
  const plan = planDtos(ctx.model);
  if (!plan.defs.length)
    return [
      javaFile(ctx, "package-info", `/** No JSON body or response with named properties was found in the input. */\npackage ${ctx.pkg};\n`),
    ];
  return plan.defs.map((d) => javaFile(ctx, d.name, recordSrc(d, ctx.pkg)));
}

export function springController(ctx: GenCtx, name = `${ctx.resource}Controller`): GenFile[] {
  const plan = planDtos(ctx.model);
  const methods = ctx.model.endpoints.map((e) => {
    const ps = [
      ...e.params.filter((p) => p.in === "path").map((p) => `@PathVariable(${L(p.ident)}) ${pjt(p.type)} ${p.ident}`),
      ...queryParams(e).map((p) => `@RequestParam(name = ${L(p.name)}, required = false) ${pjt(p.type)} ${p.ident}`),
      ...headerParams(e).map((p) => `@RequestHeader(name = ${L(p.name)}, required = false) ${pjt(p.type)} ${p.ident}`),
    ];
    const rq = plan.req.get(e);
    if (hasBody(e)) ps.push(rq ? `@Valid @RequestBody ${rq.name} body` : "@RequestBody Object body");
    const rs = plan.res.get(e);
    const ret = rs ? (rs.array ? `ResponseEntity<List<${rs.dto.name}>>` : `ResponseEntity<${rs.dto.name}>`) : "ResponseEntity<Void>";
    const sample = rs ? (rs.array ? `List.of(${sampleOf(rs.dto)})` : sampleOf(rs.dto)) : "";
    const ret2 =
      rs && e.status !== 204
        ? `ResponseEntity.status(${e.status}).body(${sample})`
        : e.status === 204
          ? "ResponseEntity.noContent().build()"
          : `ResponseEntity.status(${e.status}).build()`;
    return `    /** ${opDoc(e)}. Replace the sample response with your own logic. */\n    ${mappingAnn(e, identPath(e))}\n    public ${ret} ${e.name}(${ps.join(", ")}) {\n        // TODO: implement; the response below is a fixed sample taken from the input.\n        return ${ret2};\n    }`;
  });
  const src = `package ${ctx.pkg};

import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
public class ${name} {

${methods.join("\n\n")}
}
`;
  return [javaFile(ctx, name, src), ...springDtos(ctx).filter((f) => !f.path.endsWith("package-info.java")), ...authFilter(ctx)];
}

const POM = (ctx: GenCtx): string => `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>3.4.1</version>
        <relativePath/>
    </parent>
    <groupId>${ctx.pkg}</groupId>
    <artifactId>${pascal(ctx.resource).toLowerCase() || "api"}-api</artifactId>
    <version>0.0.1-SNAPSHOT</version>
    <properties>
        <java.version>17</java.version>
    </properties>
    <dependencies>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-web</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-validation</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-test</artifactId>
            <scope>test</scope>
        </dependency>
    </dependencies>
    <build>
        <plugins>
            <plugin>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-maven-plugin</artifactId>
            </plugin>
        </plugins>
    </build>
</project>
`;

/** Servlet filter that checks the credential against an environment variable in constant time (null when no auth is configured). */
function authFilter(ctx: GenCtx): GenFile[] {
  if (ctx.auth === "none") return [];
  const check =
    ctx.auth === "bearer"
      ? `String expected = System.getenv("${AUTH_ENV.token}");\n        String given = String.valueOf(req.getHeader("Authorization")).replaceFirst("(?i)^Bearer\\\\s+", "");`
      : ctx.auth === "api-key"
        ? `String expected = System.getenv("${AUTH_ENV.key}");\n        String given = String.valueOf(req.getHeader(${L(ctx.apiKeyHeader)}));`
        : `String expected = "Basic " + java.util.Base64.getEncoder().encodeToString((System.getenv("${AUTH_ENV.user}") + ":" + System.getenv("${AUTH_ENV.pass}")).getBytes(java.nio.charset.StandardCharsets.UTF_8));\n        String given = String.valueOf(req.getHeader("Authorization"));`;
  return [
    javaFile(
      ctx,
      "ApiCredentialFilter",
      `package ${ctx.pkg};

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Rejects requests whose credential does not match the one in the environment (constant-time comparison). */
@Component
public class ApiCredentialFilter extends OncePerRequestFilter {
    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        ${check}
        if (expected == null || expected.isBlank() || !MessageDigest.isEqual(given.getBytes(StandardCharsets.UTF_8), expected.getBytes(StandardCharsets.UTF_8))) {
            res.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            return;
        }
        chain.doFilter(req, res);
    }
}
`,
    ),
  ];
}

const appFile = (ctx: GenCtx): GenFile =>
  javaFile(
    ctx,
    "Application",
    `package ${ctx.pkg};

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class Application {
    public static void main(String[] args) {
        SpringApplication.run(Application.class, args);
    }
}
`,
  );

const adviceFile = (ctx: GenCtx): GenFile =>
  javaFile(
    ctx,
    "ApiExceptionHandler",
    `package ${ctx.pkg};

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Turns bean-validation failures into a 400 response without leaking internals. */
@RestControllerAdvice
public class ApiExceptionHandler {
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, Object>> invalid(MethodArgumentNotValidException ex) {
        var errors = ex.getBindingResult().getFieldErrors().stream().map(f -> f.getField() + ": " + f.getDefaultMessage()).toList();
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("status", 400, "errors", errors));
    }
}
`,
  );

export function springRestApi(ctx: GenCtx): GenFile[] {
  return [
    { path: "pom.xml", content: POM(ctx) },
    appFile(ctx),
    ...springController(ctx),
    adviceFile(ctx),
    { path: "src/main/resources/application.properties", content: "server.port=8080\nserver.error.include-message=never\n" },
  ];
}

export function springCrud(ctx: GenCtx): GenFile[] {
  const src =
    ctx.model.endpoints.find((e) => e.body?.fields.length && e.method === "POST") ??
    ctx.model.endpoints.find((e) => e.body?.fields.length) ??
    ctx.model.endpoints.find((e) => e.response?.fields.length);
  const raw = (src?.body?.fields.length ? src.body.fields : src?.response?.fields) ?? [];
  const fields = raw.filter((f) => f.name !== "id");
  const useFields: ApiField[] = fields.length ? fields : [{ name: "name", ident: "name", type: "string", required: true }];
  const R = ctx.resource;
  const reqComps = useFields.map(
    (f) => `        @JsonProperty(${L(f.name)}) ${f.required ? (f.type === "string" ? "@NotBlank " : "@NotNull ") : ""}${jt(f)} ${f.ident}`,
  );
  const entComps = [
    `        @JsonProperty("id") Long id`,
    ...useFields.map((f) => `        @JsonProperty(${L(f.name)}) ${jt(f)} ${f.ident}`),
  ];
  const imports = `import com.fasterxml.jackson.annotation.JsonProperty;\nimport jakarta.validation.constraints.NotBlank;\nimport jakarta.validation.constraints.NotNull;\nimport java.util.List;\nimport java.util.Map;\n`;
  const args = useFields.map((f) => `req.${f.ident}()`).join(", ");
  const base = "/" + ctx.plural;
  const controller = `package ${ctx.pkg};

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** In-memory CRUD for ${R}. Replace ${R}Repository with a database repository for real data. */
@RestController
@RequestMapping(${L(base)})
public class ${R}Controller {
    private final ${R}Repository repository;

    public ${R}Controller(${R}Repository repository) {
        this.repository = repository;
    }

    @GetMapping
    public List<${R}> list() {
        return repository.findAll();
    }

    @GetMapping("/{id}")
    public ${R} get(@PathVariable Long id) {
        return repository.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @PostMapping
    public ResponseEntity<${R}> create(@Valid @RequestBody ${R}Request req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(repository.create(req));
    }

    @PutMapping("/{id}")
    public ${R} update(@PathVariable Long id, @Valid @RequestBody ${R}Request req) {
        return repository.update(id, req).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        if (!repository.delete(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
    }
}
`;
  const repo = `package ${ctx.pkg};

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Repository;

@Repository
public class ${R}Repository {
    private final ConcurrentHashMap<Long, ${R}> store = new ConcurrentHashMap<>();
    private final AtomicLong ids = new AtomicLong();

    public List<${R}> findAll() {
        return new ArrayList<>(store.values());
    }

    public Optional<${R}> findById(Long id) {
        return Optional.ofNullable(store.get(id));
    }

    public ${R} create(${R}Request req) {
        long id = ids.incrementAndGet();
        ${R} entity = new ${R}(id, ${args});
        store.put(id, entity);
        return entity;
    }

    public Optional<${R}> update(Long id, ${R}Request req) {
        if (!store.containsKey(id)) {
            return Optional.empty();
        }
        ${R} entity = new ${R}(id, ${args});
        store.put(id, entity);
        return Optional.of(entity);
    }

    public boolean delete(Long id) {
        return store.remove(id) != null;
    }
}
`;
  return [
    { path: "pom.xml", content: POM(ctx) },
    appFile(ctx),
    javaFile(ctx, R, `package ${ctx.pkg};\n\n${imports}\npublic record ${R}(\n${entComps.join(",\n")}\n) {}\n`),
    javaFile(ctx, `${R}Request`, `package ${ctx.pkg};\n\n${imports}\npublic record ${R}Request(\n${reqComps.join(",\n")}\n) {}\n`),
    javaFile(ctx, `${R}Repository`, repo),
    javaFile(ctx, `${R}Controller`, controller),
    adviceFile(ctx),
    ...authFilter(ctx),
  ];
}
