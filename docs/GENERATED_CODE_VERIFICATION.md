# Generated code verification

Date: 2026-12-24. The worker sandboxes could not compile what the browser tools generate, so every code-emitting tool of four families was run for real and its output was compiled or syntax-checked in docker (one container at a time, `--memory 1g`, `--rm`).

Families: UUID & ID Generators (code tools), API Tools (cURL-to-X converters and API code generators), JWT Tools (integration generators), Crypto (key generators that emit key material or config).

## Method

1. `node scripts/verify-generated-code.mjs <dumpDir>` loads the real engines (same bundler and frozen clock/PRNG as the `capture-*-outputs.mjs` scripts), runs the basic (`.0`) and advanced (`.1`) documented sample of every tool of the four families and writes `<dumpDir>/<family>/<slug>.<n>.txt` (2758 outputs, 0 engine errors).
2. `node scripts/split-generated-code.mjs <dumpDir> <srcDir>` splits multi-file outputs on their `// File: x`, `----- file: x -----` and `// ===== x =====` headers and writes one real source file per language (`.cs .kt .go .php .rs .ps1 .java`). Unheaded outputs take the language of the slug; Java is named after its public type; YAML/properties-only Spring outputs are skipped.
3. Each language directory was checked in the matching image. Both scripts write only to the directory you give them (kept outside the repo).

Images used: `mcr.microsoft.com/dotnet/sdk:8.0` (and `:9.0`, removed afterwards), `golang:1.24`, `php:8.3-cli`, `eclipse-temurin:21-jdk` (JDK 25 is not accepted by kotlinc 2.0), `rust:1-slim` (removed afterwards), PowerShell 7.4.6 installed as a dotnet tool inside the dotnet SDK container (the official `mcr.microsoft.com/powershell` image is arm32/amd64 only and crashes under emulation on this Apple Silicon host; removed). Kotlin used the JetBrains `kotlinc 2.0.21` release zip (the local `zenika/kotlin` image is kotlinc 1.4 on amd64 emulation and did not finish).

Check levels used below:

- **Compile**: a real compiler front end plus type resolution against the real libraries (restored from NuGet, Go modules, crates.io or Maven Central).
- **Parse**: syntax only, no type resolution.

## Results by language

### C# (7 tools, 14 outputs): compile with `dotnet build`, net8.0, Web SDK, Nullable on

Packages restored: Microsoft.AspNetCore.Authentication.JwtBearer 8.0.x, Microsoft.IdentityModel.* 7.7.3, System.ServiceModel.Http/Primitives 8.x.

| Tool slug | Check | Result |
|---|---|---|
| curl-to-csharp | compile (top-level statements, Exe) | pass x2 |
| csharp-api-client-generator | compile (Library) | pass x2 |
| asp-net-core-api-generator | compile (controllers, Program.cs, DTOs) | pass x2 after fix (see bugs) |
| wsdl-to-csharp-client-generator | compile with System.ServiceModel packages | pass x2 with a stub `Status` class (see limits) |
| csharp-jwt-code-generator | compile with IdentityModel packages | pass x2 |
| asp-net-core-jwt-configuration-generator | compile as Web app with JwtBearer | pass x2 |
| csharp-uuid-code-generator | compile | pass x2; the basic sample uses `Guid.CreateVersion7`, which needs .NET 9 (stated in its header) and only compiled on sdk:9.0 |

### Go (5 tools, 10 outputs): `gofmt -e`, `go mod tidy` (real modules), `go vet ./...` on go1.24

| Tool slug | Check | Result |
|---|---|---|
| curl-to-go | gofmt + vet | pass x2 |
| go-api-client-generator | gofmt + vet | pass x2 |
| go-rest-api-generator | gofmt + vet | pass x2 |
| go-jwt-code-generator | gofmt + tidy (golang-jwt/jwt/v5 v5.4.0) + vet | pass x2 |
| go-uuid-code-generator | gofmt + tidy (google/uuid v1.6.0) + vet | pass x2 |

### Kotlin (4 tools, 8 outputs): `kotlinc 2.0.21` compile on a JDK 21 classpath

Libraries on the classpath: okhttp 4.12, okio 3.6, java-jwt 4.4, jackson 2.17.

| Tool slug | Check | Result |
|---|---|---|
| curl-to-kotlin | compile with okhttp | pass x2 |
| kotlin-api-client-generator | compile (JDK only) | pass x2 |
| kotlin-jwt-code-generator | compile with java-jwt | pass x2 |
| kotlin-uuid-code-generator | compile (JDK only) | pass x2 |

### PHP (6 tools, 12 outputs, 17 files): `php -l` on php 8.3 (parse only)

| Tool slug | Check | Result |
|---|---|---|
| curl-to-php | php -l | pass x2 |
| php-api-client-generator | php -l | pass x2 |
| laravel-api-generator | php -l (controllers and routes; Laravel classes are not loaded) | pass x2 |
| php-jwt-code-generator | php -l | pass x2 |
| laravel-jwt-configuration-generator | php -l on the config/auth snippets | pass x2 |
| php-uuid-code-generator | php -l | pass x2 |

### Rust (4 tools, 8 outputs): `cargo check` (type-check) on stable rust, one crate with all dependencies

Crates: reqwest 0.12 (blocking, json, multipart, rustls), urlencoding 2, serde 1, serde_json 1, jsonwebtoken 9, uuid 1 (v4, v5, v7).

| Tool slug | Check | Result |
|---|---|---|
| curl-to-rust | cargo check (bin) | pass x2 |
| rust-api-client-generator | cargo check (library body wrapped as a bin) | pass x2 |
| rust-jwt-code-generator | cargo check | pass x2 |
| rust-uuid-code-generator | cargo check | pass x2 |

### PowerShell (2 tools, 4 outputs): PowerShell 7.4.6 `Parser::ParseFile` (parse only, scripts not run)

| Tool slug | Check | Result |
|---|---|---|
| curl-to-powershell | AST parse, 0 errors | pass x2 |
| powershell-api-request-generator | AST parse, 0 errors | pass x2 |

### Java, Spring, Hibernate, JPA (27 tools, 53 outputs): `javac` compile plus a `JavacTask.parse` syntax pass

Compiled against real jars from Maven Central: Spring 6.1.6 (web, webflux, webmvc, context, test), Spring Boot 3.2.5 (+ test), Spring Security 6.2.4, Spring Data JPA 3.2.5, Spring Cloud OpenFeign 4.1.1, Hibernate Core 6.4.4, Jakarta Persistence/Servlet/Validation/JWS/XML-WS, Jackson 2.17, JUnit 5.10, Hamcrest, REST Assured 5.4, json-path, networknt json-schema-validator, nimbus-jose-jwt 9.37, Reactor. All 53 outputs parse and all 53 compile.

| Tool slugs | Check | Result |
|---|---|---|
| curl-to-java, java-api-client-generator, java-uuid-code-generator | compile (JDK only) | pass |
| curl-to-spring-restclient, curl-to-spring-resttemplate, curl-to-spring-webclient | compile with Spring | pass |
| spring-restclient-generator, spring-resttemplate-generator, spring-webclient-generator, spring-openfeign-client-generator | compile with Spring, Feign, Jackson | pass |
| spring-boot-controller-generator, spring-boot-crud-api-generator, spring-boot-dto-generator, spring-boot-rest-api-generator, openapi-server-stub-generator | compile with Spring Boot, Jakarta, Jackson | pass |
| junit-api-test-generator, rest-assured-test-generator, spring-mockmvc-test-generator, spring-webtestclient-test-generator | compile with JUnit 5, REST Assured, Spring Test | pass |
| wsdl-to-java-client-generator | compile with Jakarta/javax JWS | pass with a stub `Status` class (see limits) |
| java-jwt-code-generator | compile with nimbus-jose-jwt | pass x2 after fix (see bugs) |
| spring-security-jwt-configuration-generator, spring-security-oauth2-client-generator, spring-security-oauth2-resource-server-generator | compile with Spring Security | pass |
| hibernate-uuid-configuration-generator, spring-data-jpa-uuid-configuration-generator, spring-boot-id-generator-code | compile with Hibernate/Jakarta Persistence/Spring | pass |

Not checked: the YAML/properties output of `spring-boot-jwt-configuration-generator` and other Spring tools that emit only configuration (no Java), and the annotation processing/runtime behaviour of any Spring code (nothing was started).

### Crypto key generators (85 PEM blocks, 1 keystore)

The crypto family emits key material, certificates and keystores, not source or config for another tool. Every PEM block in the 554 sample outputs was extracted and parsed with OpenSSL 3.5.5, and the JKS keystore was listed with `keytool`.

| Kind | Check | Result |
|---|---|---|
| CERTIFICATE (6), CERTIFICATE REQUEST (2: CSR signature verified), PRIVATE KEY (21), PUBLIC KEY (34), RSA PRIVATE KEY (4, `rsa -check`), RSA PUBLIC KEY (4) | `openssl x509 / req -verify / pkey / rsa` | 71 of 71 pass |
| jks-keystore-generator | `keytool -list` | pass (JKS, 1 entry) |
| OPENSSH PRIVATE KEY (2), ENCRYPTED PRIVATE KEY (3), PGP blocks (9) | not checked (no `ssh-keygen`/gpg in the image, no passphrase) | not checked |

### Toolchain scripts

| Command | Result |
|---|---|
| `bash scripts/verify-yaml-tools.sh --native --docker` (the script lives at the repo root `scripts/`, run from `shadowtools/frontend`) | 292 engine examples pass; native 6 passed, 0 failed; docker 30 passed, 0 failed, 3 skipped (yamllint, kubeconform, cfn-lint images are not available locally). Log: this run, exit 0 |
| `node scripts/verify-xml-tools.mjs --docker` | does not run: `ERR_MODULE_NOT_FOUND` for `src/tools/client/xml/tools/edit` (Node 26 will not resolve the extension-less `.ts` imports and no `tsx` is installed). Not caused by this task; the XML tool engines were not rechecked |

## Engine bugs found and fixed

1. `src/tools/client/api/core/gen-dotnet-php.ts` (`asp-net-core-api-generator`): required string DTO members were emitted as `[property: Required, property: JsonPropertyName("x")]`. A repeated attribute target is a C# syntax error (CS1001/CS1003), so the Dtos.cs of both samples did not compile. Now `[property: Required, JsonPropertyName("x")]`. Regression test: `src/tools/client/api/__tests__/codegen-tools.test.ts` ("ASP.NET DTO records put the property: target once per attribute list").
2. `src/tools/client/jwt/tools/integration.ts` (`java-jwt-code-generator`): the Nimbus verifier was written as `new DefaultJWTClaimsSetVerifier<>(...)`, a class that does not exist (the real one is `DefaultJWTClaimsVerifier`). The sample failed with "cannot find symbol". Regression test: `src/tools/client/jwt/__tests__/integration.test.ts`.

Both fixes were confirmed against the real engine: the outputs were regenerated and the ASP.NET project (dotnet build) and the Java class (javac with nimbus-jose-jwt) compile. The two new vitest cases were written and Prettier is clean, but they had not been run when this was written because the shared `heavy.lock` was held for over 30 minutes by another worker (a hung `verify-color-ui.mjs`); run `npx vitest run src/tools/client/api/__tests__/codegen-tools.test.ts src/tools/client/jwt/__tests__/integration.test.ts` under the lock to finish.

## Findings that are not engine bugs

- `csharp-uuid-code-generator`: the basic sample needs .NET 9 (`Guid.CreateVersion7`); the generated header says so.
- `wsdl-to-csharp-client-generator` and `wsdl-to-java-client-generator` basic samples reference the WSDL complex type `Status` without defining it. The tool documents this limit (types come from svcutil/wsimport). Compiled with a one-line stub for the type.

## Honest limits

- Compiling is not running: no generated program was executed against a server (no network calls made, no database, no Spring context started), and PowerShell and PHP were parse-only.
- Only the two documented samples per tool were checked (option combinations beyond them are not covered).
- JavaScript, TypeScript, Python, Ruby, Swift, Dart, Next.js, Node.js, NestJS and shell outputs of the same families were not part of this pass; the YAML script separately checks TypeScript and Python examples.
- Library versions were the current ones at check time, chosen by me; a generated snippet that targets an older or newer major version of a library could still differ.
- The jars, `kotlinc` zip and dumps live outside the repo (scratch directory) and are not kept.
