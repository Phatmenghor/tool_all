/* Programming & Integration (21 tools): UUID code generators for twelve languages (this file), framework configuration generators
 * (code-frameworks.ts) and distributed-ID code generators (code-ids.ts). Every identifier typed by the user is validated, never interpolated raw. */
import { ctxOf, langOptions, type Ctx, type Lang, type LangSpec } from "../core/codegen";
import type { Opts } from "../../shared/opts";
import { defineTool, out, type IdTool, type Pair } from "../core/spec";
import { codeFrameworkTools } from "./code-frameworks";
import { codeIdTools } from "./code-ids";
import { JAVA_SPEC, csharpEmit, goEmit, javaEmit, kotlinEmit, rustEmit, swiftEmit } from "./code-typed";
import { JS_SPEC, dartEmit, jsEmit, phpEmit, pythonEmit, rubyEmit } from "./code-script";

interface LangDef {
  lang: Lang;
  slug: string;
  nameKh: string;
  file: (c: Ctx) => string;
  spec: LangSpec;
  emit: (c: Ctx) => string;
  overview: Pair;
  use: Pair;
  limit: Pair;
  refs: string[];
  related: string[];
  /** Options of the advanced documentation sample. */
  advanced: Record<string, string | number | boolean>;
  mime?: string;
}

const srcDesc = (en: string, kh: string): readonly [string, string] => [en, kh];
const rel = (...extra: string[]) => ["uuid-v4-generator", "uuid-v7-generator", "uuid-v5-generator", ...extra];

const LANGS: LangDef[] = [
  {
    lang: "java",
    slug: "java-uuid-code-generator",
    nameKh: "ឧបករណ៍បង្កើតកូដ UUID សម្រាប់ Java",
    file: (c) => `${c.className}.java`,
    spec: JAVA_SPEC,
    emit: javaEmit,
    overview: [
      "Writes a Java class with UUID v4 (java.util.UUID.randomUUID), v7, v5, strict parsing and formatting. java.util.UUID has no v7 and only MD5 v3, so v7 and v5 are written out per RFC 9562 or taken from uuid-creator.",
      "សរសេរថ្នាក់ Java ដែលមាន UUID v4 (java.util.UUID.randomUUID) v7 v5 ការអានតឹងរឹង និងការរៀបទម្រង់។ java.util.UUID គ្មាន v7 ហើយមានតែ v3 MD5 ដូច្នេះ v7 និង v5 ត្រូវសរសេរតាម RFC 9562 ឬយកពី uuid-creator។",
    ],
    use: [
      "you add UUID keys to a Java service and want code that matches RFC 9562, with the library choice and class and package names set for you.",
      "អ្នកបន្ថែមគន្លឹះ UUID ទៅសេវា Java ហើយចង់បានកូដដែលត្រូវតាម RFC 9562 ជាមួយការជ្រើសរើសបណ្ណាល័យ និងឈ្មោះថ្នាក់ package ដែលបានកំណត់។",
    ],
    limit: [
      "The generated v7 uses SecureRandom and the system clock and is not monotonic inside one millisecond. Class, package and function names must be plain identifiers; anything else is refused. Compile it with your own JDK before using it.",
      "v7 ដែលបានបង្កើតប្រើ SecureRandom និងនាឡិកាប្រព័ន្ធ ហើយមិន monotonic ក្នុងមីលីវិនាទីតែមួយទេ។ ឈ្មោះថ្នាក់ package និងអនុគមន៍ត្រូវជា identifier ធម្មតា; អ្វីផ្សេងត្រូវបានបដិសេធ។ កំណត់ប្រភេទដោយ JDK របស់អ្នកមុនប្រើ។",
    ],
    refs: ["javauuid", "uuidcreator", "rfc9562"],
    related: rel("spring-boot-id-generator-code"),
    advanced: { style: "class", className: "IdService", includeV5: false },
  },
  {
    lang: "javascript",
    slug: "javascript-uuid-code-generator",
    nameKh: "ឧបករណ៍បង្កើតកូដ UUID សម្រាប់ JavaScript",
    file: () => "uuid-tools.mjs",
    spec: JS_SPEC,
    emit: (c) => jsEmit(c, false),
    overview: [
      "Writes an ES module with UUID v4 (crypto.randomUUID), v7, v5, strict validation and formatting for Node.js or the browser, or wrappers around the uuid package.",
      "សរសេរ ES module ដែលមាន UUID v4 (crypto.randomUUID) v7 v5 ការផ្ទៀងផ្ទាត់តឹងរឹង និងការរៀបទម្រង់សម្រាប់ Node.js ឬកម្មវិធីរុករក ឬ wrapper លើកញ្ចប់ uuid។",
    ],
    use: [
      "you need UUIDs in Node.js, a worker or a web page without pulling a dependency for v4 and v7.",
      "អ្នកត្រូវការ UUID ក្នុង Node.js worker ឬទំព័រវេបដោយមិនត្រូវការ dependency សម្រាប់ v4 និង v7។",
    ],
    limit: [
      "crypto.randomUUID is v4 only; v7 and v5 are written out. In the browser crypto.randomUUID needs a secure context and v5 becomes async (Web Crypto). The tool checks the generated text in tests, but you still own the review.",
      "crypto.randomUUID គឺ v4 តែប៉ុណ្ណោះ; v7 និង v5 ត្រូវសរសេរចេញ។ ក្នុងកម្មវិធីរុករក crypto.randomUUID ត្រូវការបរិបទសុវត្ថិភាព ហើយ v5 ក្លាយជា async (Web Crypto)។ ឧបករណ៍ពិនិត្យអត្ថបទក្នុងតេស្ត ប៉ុន្តែអ្នកនៅតែទទួលខុសត្រូវការត្រួតពិនិត្យ។",
    ],
    refs: ["nodeuuid", "nodecrypto", "webcrypto", "rfc9562"],
    related: rel("typescript-uuid-code-generator", "nodejs-id-generator-code"),
    advanced: { style: "class", className: "Ids", runtime: "browser", includeV5: false },
  },
  {
    lang: "typescript",
    slug: "typescript-uuid-code-generator",
    nameKh: "ឧបករណ៍បង្កើតកូដ UUID សម្រាប់ TypeScript",
    file: () => "uuid-tools.ts",
    spec: JS_SPEC,
    emit: (c) => jsEmit(c, true),
    overview: [
      "Writes a typed TypeScript module with UUID v4, v7, v5, a type-guard validator and formatting for Node.js or the browser.",
      "សរសេរម៉ូឌុល TypeScript មានប្រភេទដែលមាន UUID v4 v7 v5 ឧបករណ៍ផ្ទៀងផ្ទាត់ type-guard និងការរៀបទម្រង់សម្រាប់ Node.js ឬកម្មវិធីរុករក។",
    ],
    use: [
      "you want the same helpers as the JavaScript tool with strict types for a TypeScript code base.",
      "អ្នកចង់បានឧបករណ៍ជំនួយដូចឧបករណ៍ JavaScript ជាមួយប្រភេទតឹងរឹងសម្រាប់មូលដ្ឋានកូដ TypeScript។",
    ],
    limit: [
      "Needs TypeScript 4.9 or newer and the DOM or Node typings (@types/node). crypto.randomUUID is v4 only; v7 and v5 are written out and v5 is async in the browser build.",
      "ត្រូវការ TypeScript 4.9 ឬថ្មីជាង និង typings របស់ DOM ឬ Node (@types/node)។ crypto.randomUUID គឺ v4 តែប៉ុណ្ណោះ; v7 និង v5 ត្រូវសរសេរចេញ ហើយ v5 ជា async ក្នុងកំណែកម្មវិធីរុករក។",
    ],
    refs: ["nodeuuid", "nodecrypto", "webcrypto", "rfc9562"],
    related: rel("javascript-uuid-code-generator", "nextjs-id-generator-code"),
    advanced: { style: "function", runtime: "browser", functionPrefix: "newId" },
  },
  {
    lang: "python",
    slug: "python-uuid-code-generator",
    nameKh: "ឧបករណ៍បង្កើតកូដ UUID សម្រាប់ Python",
    file: () => "uuid_tools.py",
    spec: {
      sources: {
        values: ["manual", "stdlib"],
        def: "manual",
        desc: srcDesc(
          "Manual v7 for any Python 3.10+, or uuid.uuid7() from the standard library (Python 3.14+).",
          "v7 សរសេរដោយដៃសម្រាប់ Python 3.10+ ឬ uuid.uuid7() ពី standard library (Python 3.14+)។",
        ),
      },
    },
    emit: pythonEmit,
    overview: [
      "Writes a Python module with uuid.uuid4, v7, uuid.uuid5, strict parsing and formatting using only the standard library.",
      "សរសេរម៉ូឌុល Python ដែលមាន uuid.uuid4 v7 uuid.uuid5 ការអានតឹងរឹង និងការរៀបទម្រង់ ដោយប្រើតែ standard library។",
    ],
    use: [
      "you generate UUIDs in a script, a Django or FastAPI service or a data job with no third-party package.",
      "អ្នកបង្កើត UUID ក្នុងស្គ្រីប សេវា Django ឬ FastAPI ឬការងារទិន្នន័យ ដោយគ្មានកញ្ចប់ភាគីទីបី។",
    ],
    limit: [
      "uuid.uuid7() exists only from Python 3.14; older versions use the written-out v7, which is not monotonic inside one millisecond. uuid.UUID() alone is lenient (it accepts braces and misplaced hyphens), so the code checks the strict 8-4-4-4-12 form first.",
      "uuid.uuid7() មានតែពី Python 3.14; កំណែចាស់ប្រើ v7 ដែលសរសេរចេញ ដែលមិន monotonic ក្នុងមីលីវិនាទីតែមួយ។ uuid.UUID() តែឯងខ្លាំងចិត្ត (ទទួលវង់ក្រចក និងសញ្ញាដកខុសទីតាំង) ដូច្នេះកូដពិនិត្យទម្រង់ 8-4-4-4-12 តឹងរឹងជាមុន។",
    ],
    refs: ["pyuuid", "rfc9562"],
    related: rel("uuid-validator"),
    advanced: { style: "class", className: "UuidService", source: "stdlib", includeParse: false, includeFormat: false },
  },
  {
    lang: "csharp",
    slug: "csharp-uuid-code-generator",
    nameKh: "ឧបករណ៍បង្កើតកូដ UUID សម្រាប់ C#",
    file: (c) => `${c.className}.cs`,
    spec: {
      pkg: { def: "Example.Ids" },
      sources: {
        values: ["dotnet9", "manual"],
        def: "dotnet9",
        desc: srcDesc(
          "Guid.CreateVersion7 (.NET 9+), or a written-out v7 for .NET 8.",
          "Guid.CreateVersion7 (.NET 9+) ឬ v7 សរសេរចេញសម្រាប់ .NET 8។",
        ),
      },
    },
    emit: csharpEmit,
    overview: [
      "Writes a C# class using System.Guid: Guid.NewGuid (v4), Guid.CreateVersion7 (.NET 9) or a written-out v7, v5 with SHA-1 in RFC byte order, strict parsing and the D, N, B formats.",
      "សរសេរថ្នាក់ C# ដោយប្រើ System.Guid៖ Guid.NewGuid (v4) Guid.CreateVersion7 (.NET 9) ឬ v7 សរសេរចេញ v5 ជាមួយ SHA-1 តាមលំដាប់បៃ RFC ការអានតឹងរឹង និងទម្រង់ D N B។",
    ],
    use: [
      "you generate keys for ASP.NET, EF Core or SQL Server and need correct v5 and v7 handling.",
      "អ្នកបង្កើតគន្លឹះសម្រាប់ ASP.NET EF Core ឬ SQL Server ហើយត្រូវការ v5 និង v7 ត្រឹមត្រូវ។",
    ],
    limit: [
      "Guid keeps the first three groups in little-endian memory order, so the code uses the bigEndian constructor (.NET 8+) to get RFC byte order. SQL Server sorts uniqueidentifier differently from text order, so v7 does not sort in time order there. SHA-1 is used only for the name-based derivation.",
      "Guid រក្សា ៣ ក្រុមដំបូងតាមលំដាប់ក្នុងអង្គចងចាំ little-endian ដូច្នេះកូដប្រើ constructor bigEndian (.NET 8+) ដើម្បីបានលំដាប់បៃ RFC។ SQL Server តម្រៀប uniqueidentifier ខុសពីលំដាប់អត្ថបទ ដូច្នេះ v7 មិនតម្រៀបតាមពេលវេលានៅទីនោះទេ។ SHA-1 ប្រើសម្រាប់ការបង្កើតតាមឈ្មោះតែប៉ុណ្ណោះ។",
    ],
    refs: ["guid", "rfc9562", "sqlserver"],
    related: rel("guid-generator", "uuid-to-guid"),
    advanced: { style: "class", className: "IdFactory", source: "manual", packageName: "Shop.Core" },
  },
  {
    lang: "kotlin",
    slug: "kotlin-uuid-code-generator",
    nameKh: "ឧបករណ៍បង្កើតកូដ UUID សម្រាប់ Kotlin",
    file: (c) => `${c.className}.kt`,
    spec: {
      pkg: { def: "com.example.ids" },
      sources: {
        values: ["kotlin-uuid", "jvm-uuid"],
        def: "kotlin-uuid",
        desc: srcDesc(
          "kotlin.uuid.Uuid (experimental, Kotlin 2.0.20+) or java.util.UUID.",
          "kotlin.uuid.Uuid (ពិសោធន៍ Kotlin 2.0.20+) ឬ java.util.UUID។",
        ),
      },
    },
    emit: kotlinEmit,
    overview: [
      "Writes Kotlin code with UUID v4, v7, v5, strict parsing and formatting on kotlin.uuid.Uuid (experimental, opt-in) or on the JVM java.util.UUID.",
      "សរសេរកូដ Kotlin ដែលមាន UUID v4 v7 v5 ការអានតឹងរឹង និងការរៀបទម្រង់លើ kotlin.uuid.Uuid (ពិសោធន៍ ត្រូវ opt-in) ឬលើ java.util.UUID របស់ JVM។",
    ],
    use: [
      "you write Kotlin services or multiplatform code and want idiomatic UUID helpers.",
      "អ្នកសរសេរសេវា Kotlin ឬកូដ multiplatform ហើយចង់បានឧបករណ៍ជំនួយ UUID តាមលំនាំភាសា។",
    ],
    limit: [
      "kotlin.uuid.Uuid was introduced as an experimental API in Kotlin 2.0.20 and needs @OptIn(ExperimentalUuidApi::class); its status can change in later releases, so check the Kotlin release notes. v7 and v5 are written out with the JDK SHA-1 and SecureRandom, so the code is JVM-only.",
      "kotlin.uuid.Uuid ត្រូវបានណែនាំជា API ពិសោធន៍ក្នុង Kotlin 2.0.20 ហើយត្រូវការ @OptIn(ExperimentalUuidApi::class); ស្ថានភាពអាចប្តូរក្នុងកំណែក្រោយ ដូច្នេះពិនិត្យកំណត់ហេតុចេញផ្សាយរបស់ Kotlin។ v7 និង v5 ត្រូវសរសេរចេញជាមួយ SHA-1 និង SecureRandom របស់ JDK ដូច្នេះកូដសម្រាប់តែ JVM។",
    ],
    refs: ["kotlinuuid", "javauuid", "rfc9562"],
    related: rel("java-uuid-code-generator"),
    advanced: { style: "class", className: "IdService", source: "jvm-uuid", includeFormat: false },
  },
  {
    lang: "go",
    slug: "go-uuid-code-generator",
    nameKh: "ឧបករណ៍បង្កើតកូដ UUID សម្រាប់ Go",
    file: () => "uuid.go",
    spec: { pkg: { def: "ids" } },
    emit: goEmit,
    overview: [
      "Writes a Go file on github.com/google/uuid: New (v4), NewV7, NewSHA1 (v5), strict parsing and formatting.",
      "សរសេរឯកសារ Go លើ github.com/google/uuid៖ New (v4) NewV7 NewSHA1 (v5) ការអានតឹងរឹង និងការរៀបទម្រង់។",
    ],
    use: [
      "you need UUID helpers in a Go service; the standard library has no UUID package.",
      "អ្នកត្រូវការឧបករណ៍ជំនួយ UUID ក្នុងសេវា Go; standard library គ្មានកញ្ចប់ UUID ទេ។",
    ],
    limit: [
      "NewV7 needs github.com/google/uuid v1.6.0 or newer and returns an error. uuid.Parse accepts braces, urn: and 32 hex digits, so the code first requires the 36-character form. Package names must be a single lower-case identifier.",
      "NewV7 ត្រូវការ github.com/google/uuid v1.6.0 ឬថ្មីជាង ហើយត្រឡប់កំហុស។ uuid.Parse ទទួលវង់ក្រចក urn: និង hex ៣២ ខ្ទង់ ដូច្នេះកូដតម្រូវទម្រង់ ៣៦ តួជាមុន។ ឈ្មោះ package ត្រូវជា identifier អក្សរតូចតែមួយ។",
    ],
    refs: ["googleuuid", "rfc9562"],
    related: rel("snowflake-id-generator-code"),
    advanced: { style: "class", className: "Generator", packageName: "idgen", includeFormat: false },
  },
  {
    lang: "rust",
    slug: "rust-uuid-code-generator",
    nameKh: "ឧបករណ៍បង្កើតកូដ UUID សម្រាប់ Rust",
    file: () => "uuid_tools.rs",
    spec: {},
    emit: rustEmit,
    overview: [
      "Writes Rust code on the uuid crate: Uuid::new_v4, now_v7, new_v5, strict parsing and formatting, with the matching Cargo.toml features.",
      "សរសេរកូដ Rust លើ uuid crate៖ Uuid::new_v4 now_v7 new_v5 ការអានតឹងរឹង និងការរៀបទម្រង់ ជាមួយ features Cargo.toml ដែលត្រូវគ្នា។",
    ],
    use: [
      "you add UUIDs to a Rust service or CLI and want the right crate features enabled.",
      "អ្នកបន្ថែម UUID ទៅសេវា Rust ឬ CLI ហើយចង់បាន features របស់ crate ដែលត្រឹមត្រូវ។",
    ],
    limit: [
      "The uuid crate gates each version behind a Cargo feature (v4, v5, v7); the header lists the ones this code needs. Uuid::parse_str also takes simple, braced and urn forms, so the code requires the 36-character form first.",
      "uuid crate បិទកំណែនីមួយៗក្រោយ feature របស់ Cargo (v4 v5 v7); ក្បាលរាយតម្រូវការរបស់កូដនេះ។ Uuid::parse_str ក៏ទទួលទម្រង់ simple braced និង urn ដូច្នេះកូដតម្រូវទម្រង់ ៣៦ តួជាមុន។",
    ],
    refs: ["rustuuid", "rfc9562"],
    related: rel(),
    advanced: { style: "class", className: "Ids", includeV5: false },
  },
  {
    lang: "php",
    slug: "php-uuid-code-generator",
    nameKh: "ឧបករណ៍បង្កើតកូដ UUID សម្រាប់ PHP",
    file: (c) => `${c.className}.php`,
    spec: { pkg: { def: "App\\Ids" } },
    emit: phpEmit,
    overview: [
      "Writes PHP code on ramsey/uuid: Uuid::uuid4, uuid7, uuid5, strict parsing and formatting, as namespaced functions or a class.",
      "សរសេរកូដ PHP លើ ramsey/uuid៖ Uuid::uuid4 uuid7 uuid5 ការអានតឹងរឹង និងការរៀបទម្រង់ ជាអនុគមន៍ក្នុង namespace ឬថ្នាក់។",
    ],
    use: ["you add UUID keys to a Laravel, Symfony or plain PHP application.", "អ្នកបន្ថែមគន្លឹះ UUID ទៅកម្មវិធី Laravel Symfony ឬ PHP ធម្មតា។"],
    limit: [
      "PHP has no built-in UUID generator, so this needs composer require ramsey/uuid; Uuid::uuid7 needs ramsey/uuid 4.7 or newer. The code cannot be checked here with a PHP binary, so lint it with php -l before use.",
      "PHP គ្មានម៉ាស៊ីនបង្កើត UUID ភ្ជាប់មកជាមួយទេ ដូច្នេះត្រូវ composer require ramsey/uuid; Uuid::uuid7 ត្រូវការ ramsey/uuid 4.7 ឬថ្មីជាង។ កូដមិនអាចពិនិត្យនៅទីនេះដោយ PHP binary ទេ ដូច្នេះសូមពិនិត្យដោយ php -l មុនប្រើ។",
    ],
    refs: ["ramseyuuid", "rfc9562"],
    related: rel(),
    advanced: { style: "class", className: "UuidFactory", packageName: "Shop\\Support", includeParse: false, includeFormat: false },
  },
  {
    lang: "ruby",
    slug: "ruby-uuid-code-generator",
    nameKh: "ឧបករណ៍បង្កើតកូដ UUID សម្រាប់ Ruby",
    file: () => "uuid_tools.rb",
    spec: {
      sources: {
        values: ["manual", "stdlib"],
        def: "manual",
        desc: srcDesc(
          "Manual v7 for any Ruby, or SecureRandom.uuid_v7 (Ruby 3.3+).",
          "v7 សរសេរដោយដៃសម្រាប់ Ruby ណាមួយ ឬ SecureRandom.uuid_v7 (Ruby 3.3+)។",
        ),
      },
    },
    emit: rubyEmit,
    overview: [
      "Writes a Ruby module with SecureRandom.uuid (v4), v7, v5 with Digest::SHA1, strict parsing and formatting using only the standard library.",
      "សរសេរម៉ូឌុល Ruby ដែលមាន SecureRandom.uuid (v4) v7 v5 ជាមួយ Digest::SHA1 ការអានតឹងរឹង និងការរៀបទម្រង់ ដោយប្រើតែ standard library។",
    ],
    use: [
      "you generate UUIDs in a Rails app, a script or a gem without an extra dependency.",
      "អ្នកបង្កើត UUID ក្នុងកម្មវិធី Rails ស្គ្រីប ឬ gem ដោយគ្មាន dependency បន្ថែម។",
    ],
    limit: [
      "SecureRandom.uuid_v7 exists only from Ruby 3.3; the manual source works on older versions and is not monotonic inside one millisecond. Ruby has no UUID v5 in the standard library, so it is written out with Digest::SHA1.",
      "SecureRandom.uuid_v7 មានតែពី Ruby 3.3; ប្រភពសរសេរដោយដៃដំណើរការលើកំណែចាស់ ហើយមិន monotonic ក្នុងមីលីវិនាទីតែមួយ។ Ruby គ្មាន UUID v5 ក្នុង standard library ទេ ដូច្នេះវាត្រូវសរសេរចេញជាមួយ Digest::SHA1។",
    ],
    refs: ["rubyrandom", "rfc9562"],
    related: rel(),
    advanced: { style: "class", className: "UuidTools", source: "stdlib", includeV5: false },
  },
  {
    lang: "swift",
    slug: "swift-uuid-code-generator",
    nameKh: "ឧបករណ៍បង្កើតកូដ UUID សម្រាប់ Swift",
    file: () => "UuidTools.swift",
    spec: {},
    emit: swiftEmit,
    overview: [
      "Writes Swift code on Foundation's UUID: UUID() (v4), a written-out v7, v5 with CryptoKit SHA-1, strict parsing and lower-case formatting.",
      "សរសេរកូដ Swift លើ UUID របស់ Foundation៖ UUID() (v4) v7 សរសេរចេញ v5 ជាមួយ CryptoKit SHA-1 ការអានតឹងរឹង និងការរៀបទម្រង់អក្សរតូច។",
    ],
    use: ["you generate identifiers in an iOS, macOS or server-side Swift app.", "អ្នកបង្កើតលេខសម្គាល់ក្នុងកម្មវិធី iOS macOS ឬ Swift ផ្នែកម៉ាស៊ីនមេ។"],
    limit: [
      "Foundation has no v7 or v5 generator, so both are written out; v5 uses CryptoKit (Apple platforms), on Linux use swift-crypto. UUID.uuidString is upper case, the formatter lower-cases it unless you ask for upper case.",
      "Foundation គ្មានម៉ាស៊ីនបង្កើត v7 ឬ v5 ទេ ដូច្នេះទាំងពីរត្រូវសរសេរចេញ; v5 ប្រើ CryptoKit (វេទិកា Apple) នៅលើ Linux ប្រើ swift-crypto។ UUID.uuidString ជាអក្សរធំ អ្នករៀបទម្រង់ប្តូរជាអក្សរតូច លើកលែងតែអ្នកស្នើអក្សរធំ។",
    ],
    refs: ["swiftuuid", "rfc9562"],
    related: rel(),
    advanced: { style: "class", className: "IdTools", includeV5: false },
  },
  {
    lang: "dart",
    slug: "dart-uuid-code-generator",
    nameKh: "ឧបករណ៍បង្កើតកូដ UUID សម្រាប់ Dart",
    file: () => "uuid_tools.dart",
    spec: {},
    emit: dartEmit,
    overview: [
      "Writes Dart code on the uuid package: v4, v7, v5 with the DNS namespace, strict validation, parsing and formatting for Flutter and server-side Dart.",
      "សរសេរកូដ Dart លើកញ្ចប់ uuid៖ v4 v7 v5 ជាមួយ namespace DNS ការផ្ទៀងផ្ទាត់តឹងរឹង ការអាន និងការរៀបទម្រង់សម្រាប់ Flutter និង Dart ផ្នែកម៉ាស៊ីនមេ។",
    ],
    use: ["you generate IDs in a Flutter app or a Dart backend.", "អ្នកបង្កើតលេខសម្គាល់ក្នុងកម្មវិធី Flutter ឬ backend Dart។"],
    limit: [
      "The Dart SDK has no UUID class, so this needs dart pub add uuid (4.x for v7 and Namespace). Strict validation also requires a valid version and variant, so the nil and max UUIDs are rejected.",
      "Dart SDK គ្មានថ្នាក់ UUID ទេ ដូច្នេះត្រូវ dart pub add uuid (4.x សម្រាប់ v7 និង Namespace)។ ការផ្ទៀងផ្ទាត់តឹងរឹងក៏តម្រូវកំណែ និង variant ត្រឹមត្រូវ ដូច្នេះ nil និង max UUID ត្រូវបានបដិសេធ។",
    ],
    refs: ["dartuuid", "rfc9562"],
    related: rel(),
    advanced: { style: "class", className: "Ids", includeFormat: false },
  },
];

const run = (d: LangDef) => (o: Opts) => {
  const c = ctxOf(d.lang, o, d.spec);
  const text = d.emit(c);
  return out(
    text,
    c.style === "snippet" ? `snippet.${d.file(c).split(".").pop()}` : d.file(c),
    { language: d.lang, style: c.style, lines: text.split("\n").length - 1 },
    d.mime ?? "text/plain",
  );
};

const langTools = Object.fromEntries(
  LANGS.map((d) => [
    d.slug,
    defineTool({
      nameKh: d.nameKh,
      overview: d.overview,
      use: d.use,
      limit: d.limit,
      options: langOptions(d.spec),
      samples: [{ style: "function" }, d.advanced],
      related: d.related,
      refs: d.refs,
      run: run(d),
    }),
  ]),
);

export const codeTools: Record<string, IdTool> = { ...langTools, ...codeFrameworkTools, ...codeIdTools };
