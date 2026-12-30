import { notice } from "./notice";
/* Programming & Integration: faker-library code generators and framework seeders/fixtures. The output code is deterministic where the library supports seeding, and embeds sample data for field types that have no library call. */
import { camel, callFor, csType, lit, LIB_NAME, pascal, snake, tsType, type Lib } from "../core/codegen";
import { hashSeed } from "../core/rng";
import type { Row } from "../core/format";
import { makeRows, parseFields, startRun, sel, text, type DgOption, type Run } from "../core/spec";
import { insertSql } from "../core/sqlgen";
import type { Body } from "./build";

const n = (name: string, def: number, min = 1, max = 100000): DgOption => ({ name, type: "number", default: def, min, max });
const FIELDS = "id:seq(1),firstName,lastName,email,phone,city,active:boolean,created:pastDate(365)";
const baseOpts = (extra: DgOption[] = [], countDef = 10): DgOption[] => [
  n("count", countDef, 1, 5000),
  { name: "seed", type: "text", default: "" },
  sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
  { name: "entity", type: "text", default: "User" },
  { name: "fields", type: "textarea", default: FIELDS },
  ...extra,
];
const SAMPLES = (
  extra: Record<string, string | number | boolean> = {},
): readonly [Record<string, string | number | boolean>, Record<string, string | number | boolean>] => [
  { count: 3, seed: "demo", entity: "User", fields: FIELDS, ...extra },
  { count: 3, seed: "khmer", locale: "kh", entity: "Customer", fields: "id:seq(1),fullName,province,khMobile", ...extra },
];

interface Ctx {
  run: Run;
  entity: string;
  fields: { name: string; type: string; args: string[] }[];
  rows: Row[];
  count: number;
  seedNum: number;
}
function ctxOf(o: Parameters<Body["run"]>[0]): Ctx {
  const run = startRun(o, { count: 10, format: "text" });
  const fields = parseFields(o.str("fields", FIELDS) || FIELDS);
  const entity = (o.str("entity", "User") || "User").replace(/[^A-Za-z0-9_]/g, "") || "User";
  const rows = makeRows(run, fields.map((f) => `${f.name}:${f.type}${f.args.length ? `(${f.args.join(";")})` : ""}`).join(","));
  return { run, entity, fields, rows, count: run.count, seedNum: hashSeed(run.seed)[0] % 1_000_000_000 };
}
const first = (c: Ctx) => c.rows[0] ?? {};
const isIdx = (t: string) => t === "seq" || t === "id";

/** Faker-library program. */
/** Go exported field name with the standard initialisms (ID, URL, IP). */
const goName = (s: string): string => pascal(s).replace(/(Id|Url|Ip|Uuid)(?=[A-Z0-9]|$)/g, (m) => m.toUpperCase());
function fakerTool(lib: Lib, ext: string, name: string, related: string[]): Body {
  const render = (c: Ctx): string => {
    const E = c.entity,
      sampleCap = Math.min(c.count, 50);
    const exprs = c.fields.map((f) => ({
      f,
      call: isIdx(f.type) ? null : callFor(lib, f),
      idx: isIdx(f.type),
      lit: c.rows.slice(0, sampleCap).map((r) => r[f.name]),
    }));
    const arrLit = (v: unknown[], lang: Parameters<typeof lit>[1] = "c") => `[${v.map((x) => lit(x, lang)).join(", ")}]`;
    const L = (e: (typeof exprs)[number]) => (lang: Parameters<typeof lit>[1]) => arrLit(e.lit, lang);
    const start = c.fields.find((f) => isIdx(f.type))?.args[0];
    const startN = start !== undefined && Number.isFinite(Number(start)) ? Number(start) : 1;
    switch (lib) {
      case "js":
      case "ts": {
        const t = lib === "ts";
        const jsSamples = exprs
          .filter((e) => !e.call && !e.idx)
          .map((e) => `const ${camel(e.f.name)}Samples = ${L(e)("c")};`)
          .join("\n");
        return `import { faker } from "@faker-js/faker";\n\nfaker.seed(${c.seedNum});\n${jsSamples ? "\n" + jsSamples + "\n" : ""}${t ? `\nexport interface ${pascal(E)} {\n${exprs.map((e) => `  ${e.f.name}: ${tsType(first(c)[e.f.name])};`).join("\n")}\n}\n` : ""}\nexport function make${pascal(E)}(i${t ? ": number" : ""})${t ? `: ${pascal(E)}` : ""} {\n  return {\n${exprs.map((e) => `    ${e.f.name}: ${e.idx ? `i + ${startN}` : (e.call ?? `${camel(e.f.name)}Samples[i % ${e.lit.length}]`)},`).join("\n")}\n  };\n}\n\nexport const records = Array.from({ length: ${c.count} }, (_, i) => make${pascal(E)}(i));\nconsole.log(JSON.stringify(records, null, 2));`;
      }
      case "python":
        return `from faker import Faker\n\nFaker.seed(${c.seedNum})\nfake = Faker()\n\n${exprs
          .filter((e) => !e.call && !e.idx)
          .map((e) => `${snake(e.f.name).toUpperCase()}_SAMPLES = ${L(e)("py")}`)
          .join(
            "\n",
          )}\n\n\ndef make_${snake(E)}(i):\n    return {\n${exprs.map((e) => `        "${e.f.name}": ${e.idx ? `i + ${startN}` : (e.call ?? `${snake(e.f.name).toUpperCase()}_SAMPLES[i % ${e.lit.length}]`)},`).join("\n")}\n    }\n\n\nrecords = [make_${snake(E)}(i) for i in range(${c.count})]\nprint(records)`;
      case "java":
      case "datafaker": {
        const pkg = lib === "java" ? "com.github.javafaker.Faker" : "net.datafaker.Faker";
        return `import ${pkg};\nimport java.util.*;\nimport java.util.concurrent.TimeUnit;\n\npublic class ${pascal(E)}Generator {\n${exprs
          .filter((e) => !e.call && !e.idx)
          .map((e) => `    static final Object[] ${e.f.name.toUpperCase()}_SAMPLES = {${e.lit.map((x) => lit(x)).join(", ")}};`)
          .join(
            "\n",
          )}\n\n    public static void main(String[] args) {\n        Faker faker = new Faker(new Random(${c.seedNum}L));\n        List<Map<String, Object>> rows = new ArrayList<>();\n        for (int i = 0; i < ${c.count}; i++) {\n            Map<String, Object> row = new LinkedHashMap<>();\n${exprs.map((e) => `            row.put("${e.f.name}", ${e.idx ? `i + ${startN}` : (e.call ?? `${e.f.name.toUpperCase()}_SAMPLES[i % ${e.lit.length}]`)});`).join("\n")}\n            rows.add(row);\n        }\n        rows.forEach(System.out::println);\n    }\n}`;
      }
      case "kotlin":
        return `import net.datafaker.Faker\nimport java.util.Random\nimport java.util.concurrent.TimeUnit\n\n${exprs
          .filter((e) => !e.call && !e.idx)
          .map((e) => `val ${camel(e.f.name)}Samples = listOf(${e.lit.map((x) => lit(x)).join(", ")})`)
          .join(
            "\n",
          )}\n\nfun main() {\n    val faker = Faker(Random(${c.seedNum}L))\n    val rows = (0 until ${c.count}).map { i ->\n        mapOf(\n${exprs.map((e) => `            "${e.f.name}" to ${e.idx ? `i + ${startN}` : (e.call ?? `${camel(e.f.name)}Samples[i % ${e.lit.length}]`)}`).join(",\n")}\n        )\n    }\n    rows.forEach(::println)\n}`;
      case "csharp": {
        const samples = exprs
          .filter((e) => !e.call && !e.idx)
          .map((e) => `string[] ${camel(e.f.name)}Samples = ${L(e)("c").replace("[", "{ ").replace(/\]$/, " }")};`)
          .join("\n");
        return `using System;\nusing System.Linq;\nusing Bogus;\n\nRandomizer.Seed = new Random(${c.seedNum});\n\n${samples ? samples + "\n\n" : ""}var index = 0;\n\nvar faker = new Faker<${pascal(E)}>()\n${exprs.map((e) => `    .RuleFor(x => x.${pascal(e.f.name)}, ${e.idx ? `f => ++index + ${startN - 1}` : e.call ? `f => ${e.call}` : `f => ${camel(e.f.name)}Samples[(index++) % ${e.lit.length}].ToString()`})`).join("\n")};\n\nforeach (var row in faker.Generate(${c.count}))\n    Console.WriteLine(System.Text.Json.JsonSerializer.Serialize(row));\n\npublic class ${pascal(E)}\n{\n${exprs.map((e) => `    public ${csType(first(c)[e.f.name])} ${pascal(e.f.name)} { get; set; }`).join("\n")}\n}`;
      }
      case "php":
        return `<?php\nrequire_once 'vendor/autoload.php';\n\n$faker = Faker\\Factory::create();\n$faker->seed(${c.seedNum});\n\n${exprs
          .filter((e) => !e.call && !e.idx)
          .map((e) => `$${camel(e.f.name)}Samples = ${L(e)("php")};`)
          .join(
            "\n",
          )}\n\n$rows = [];\nfor ($i = 0; $i < ${c.count}; $i++) {\n    $rows[] = [\n${exprs.map((e) => `        '${e.f.name}' => ${e.idx ? `$i + ${startN}` : (e.call ?? `$${camel(e.f.name)}Samples[$i % ${e.lit.length}]`)},`).join("\n")}\n    ];\n}\necho json_encode($rows, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);`;
      case "ruby":
        return `require 'faker'\nrequire 'securerandom'\nrequire 'json'\n\nFaker::Config.random = Random.new(${c.seedNum})\n\n${exprs
          .filter((e) => !e.call && !e.idx)
          .map((e) => `${snake(e.f.name).toUpperCase()}_SAMPLES = ${L(e)("ruby")}.freeze`)
          .join(
            "\n",
          )}\n\nrows = Array.new(${c.count}) do |i|\n  {\n${exprs.map((e) => `    ${snake(e.f.name)}: ${e.idx ? `i + ${startN}` : (e.call ?? `${snake(e.f.name).toUpperCase()}_SAMPLES[i % ${e.lit.length}]`)}`).join(",\n")}\n  }\nend\nputs JSON.pretty_generate(rows)`;
      case "go":
        return `package main\n\nimport (\n\t"encoding/json"\n\t"fmt"\n\n\t"github.com/brianvoe/gofakeit/v7"\n)\n\ntype ${pascal(E)} struct {\n${exprs.map((e) => `\t${goName(e.f.name)} ${typeof first(c)[e.f.name] === "boolean" ? "bool" : typeof first(c)[e.f.name] === "number" ? (Number.isInteger(first(c)[e.f.name]) ? "int" : "float64") : "string"} \`json:"${e.f.name}"\``).join("\n")}\n}\n\nfunc main() {\n\tgofakeit.Seed(${c.seedNum})\n${exprs
          .filter((e) => !e.call && !e.idx)
          .map(
            (e) =>
              `\t${camel(e.f.name)}Samples := []${typeof first(c)[e.f.name] === "boolean" ? "bool" : typeof first(c)[e.f.name] === "number" ? "float64" : "string"}{${e.lit.map((x) => lit(x, "go")).join(", ")}}`,
          )
          .join(
            "\n",
          )}\n\trows := make([]${pascal(E)}, 0, ${c.count})\n\tfor i := 0; i < ${c.count}; i++ {\n\t\trows = append(rows, ${pascal(E)}{\n${exprs.map((e) => `\t\t\t${goName(e.f.name)}: ${e.idx ? `i + ${startN}` : (e.call ?? `${camel(e.f.name)}Samples[i%${e.lit.length}]`)},`).join("\n")}\n\t\t})\n\t}\n\tout, _ := json.MarshalIndent(rows, "", "  ")\n\tfmt.Println(string(out))\n}`;
      case "rust":
        return `use fake::faker::address::en::*;\nuse fake::faker::company::en::*;\nuse fake::faker::internet::en::*;\nuse fake::faker::name::en::*;\nuse fake::faker::phone_number::en::*;\nuse fake::Fake;\nuse rand::{rngs::StdRng, SeedableRng};\n\n#[derive(Debug)]\nstruct ${pascal(E)} {\n${exprs.map((e) => `    ${snake(e.f.name)}: ${typeof first(c)[e.f.name] === "boolean" ? "bool" : typeof first(c)[e.f.name] === "number" ? (Number.isInteger(first(c)[e.f.name]) ? "i64" : "f64") : "String"},`).join("\n")}\n}\n\nfn main() {\n    let mut rng = StdRng::seed_from_u64(${c.seedNum});\n${exprs
          .filter((e) => !e.call && !e.idx)
          .map(
            (e) =>
              `    let ${snake(e.f.name)}_samples = [${e.lit.map((x) => (typeof x === "string" ? `${lit(x)}.to_string()` : lit(x))).join(", ")}];`,
          )
          .join(
            "\n",
          )}\n    let rows: Vec<${pascal(E)}> = (0..${c.count}).map(|i| ${pascal(E)} {\n${exprs.map((e) => `        ${snake(e.f.name)}: ${e.idx ? `i + ${startN}` : (e.call ?? `${snake(e.f.name)}_samples[i as usize % ${e.lit.length}].clone()`)},`).join("\n")}\n    }).collect();\n    for row in rows { println!("{:?}", row); }\n}`;
    }
  };
  return {
    options: baseOpts(),
    samples: SAMPLES(),
    related,
    refs: lib === "datafaker" || lib === "kotlin" || lib === "java" ? ["datafaker"] : lib === "csharp" ? ["bogus"] : ["faker"],
    what: [`${LIB_NAME[lib]} code`, `កូដ ${LIB_NAME[lib]}`],
    run: (o) => {
      const c = ctxOf(o);
      return text(render(c), `${pascal(c.entity)}Generator.${ext}`, { seed: c.run.seed, library: LIB_NAME[lib] }, "text/plain");
    },
  };
}

/** Framework file generated from embedded rows. */
function fileTool(c: {
  name: string;
  file: (e: string) => string;
  what: [string, string];
  related: string[];
  refs?: string[];
  extra?: DgOption[];
  sampleExtra?: Record<string, string | number | boolean>;
  render: (x: Ctx, o: Parameters<Body["run"]>[0]) => string;
}): Body {
  return {
    options: baseOpts(c.extra),
    samples: SAMPLES(c.sampleExtra),
    related: c.related,
    refs: c.refs ?? ["faker"],
    what: c.what,
    run: (o) => {
      const x = ctxOf(o);
      return text(c.render(x, o), c.file(pascal(x.entity)), { seed: x.run.seed, rows: x.rows.length }, "text/plain");
    },
  };
}
const J = (v: unknown) => JSON.stringify(v);
const rowsJson = (x: Ctx) => JSON.stringify(x.rows, null, 2);
/** JSON as a Python literal: only the bare words outside strings are renamed. */
const PY_WORDS: Record<string, string> = { true: "True", false: "False", null: "None" };
const pyJson = (v: unknown) =>
  JSON.stringify(v, null, 4).replace(
    /("(?:\\.|[^"\\])*")|\b(true|false|null)\b/g,
    (_m, str: string | undefined, word: string) => str ?? PY_WORDS[word],
  );
/** One field of a JUnit @CsvSource line: single-quoted when a comma, quote or edge space would change it. */
const csvCell = (v: unknown) => {
  const s = String(v);
  return /[,'"\r\n]|^\s|\s$|^$/.test(s) ? `'${s.replaceAll("'", "''")}'` : s;
};
const indent = (s: string, k: number) =>
  s
    .split("\n")
    .map((l) => " ".repeat(k) + l)
    .join("\n");
const javaRows = (x: Ctx, builder: (r: Row) => string) => x.rows.map(builder).join(",\n");
const entityFields = (x: Ctx) => x.fields.filter((f) => !isIdx(f.type));
const sqlRows = (x: Ctx) => x.rows;

const prismaModel = (x: Ctx) =>
  `model ${pascal(x.entity)} {\n  id Int @id @default(autoincrement())\n${entityFields(x)
    .map(
      (f) =>
        `  ${f.name} ${typeof first(x)[f.name] === "boolean" ? "Boolean" : typeof first(x)[f.name] === "number" ? (Number.isInteger(first(x)[f.name]) ? "Int" : "Float") : "String"}`,
    )
    .join("\n")}\n}`;

export const programmingTools: Record<string, Body> = {
  "java-faker-code-generator": fakerTool("java", "java", "java", [
    "datafaker-code-generator",
    "kotlin-fake-data-code-generator",
    "spring-boot-data-seeder-generator",
  ]),
  "datafaker-code-generator": fakerTool("datafaker", "java", "datafaker", [
    "java-faker-code-generator",
    "kotlin-fake-data-code-generator",
    "datafaker-library-reference",
  ]),
  "javascript-faker-code-generator": fakerTool("js", "js", "js", [
    "typescript-faker-code-generator",
    "node-js-mock-data-generator",
    "jest-mock-data-generator",
  ]),
  "typescript-faker-code-generator": fakerTool("ts", "ts", "ts", [
    "javascript-faker-code-generator",
    "next-js-mock-data-generator",
    "playwright-test-data-generator",
  ]),
  "python-faker-code-generator": fakerTool("python", "py", "py", [
    "pytest-fixture-generator",
    "django-fixture-generator",
    "faker-library-reference",
  ]),
  "c-bogus-code-generator": fakerTool("csharp", "cs", "cs", [
    "entity-framework-seed-generator",
    "java-faker-code-generator",
    "faker-library-reference",
  ]),
  "php-faker-code-generator": fakerTool("php", "php", "php", [
    "laravel-seeder-generator",
    "ruby-faker-code-generator",
    "faker-library-reference",
  ]),
  "ruby-faker-code-generator": fakerTool("ruby", "rb", "rb", [
    "php-faker-code-generator",
    "python-faker-code-generator",
    "faker-library-reference",
  ]),
  "go-fake-data-code-generator": fakerTool("go", "go", "go", [
    "rust-fake-data-code-generator",
    "python-faker-code-generator",
    "faker-library-reference",
  ]),
  "kotlin-fake-data-code-generator": fakerTool("kotlin", "kt", "kt", [
    "datafaker-code-generator",
    "java-faker-code-generator",
    "spring-boot-test-fixture-generator",
  ]),
  "rust-fake-data-code-generator": fakerTool("rust", "rs", "rs", [
    "go-fake-data-code-generator",
    "python-faker-code-generator",
    "faker-library-reference",
  ]),

  "spring-boot-data-seeder-generator": fileTool({
    name: "seeder",
    file: (e) => `${e}DataSeeder.java`,
    what: ["a Spring Boot CommandLineRunner seeder", "ឧបករណ៍បញ្ចូលទិន្នន័យ Spring Boot CommandLineRunner"],
    related: ["spring-boot-test-fixture-generator", "spring-data-jpa-test-data-generator", "flyway-seed-migration-generator"],
    refs: ["flyway"],
    render: (x) =>
      `import org.springframework.boot.CommandLineRunner;\nimport org.springframework.context.annotation.Profile;\nimport org.springframework.stereotype.Component;\n\n@Component\n@Profile("dev")\npublic class ${pascal(x.entity)}DataSeeder implements CommandLineRunner {\n    private final ${pascal(x.entity)}Repository repository;\n\n    public ${pascal(x.entity)}DataSeeder(${pascal(x.entity)}Repository repository) {\n        this.repository = repository;\n    }\n\n    @Override\n    public void run(String... args) {\n        if (repository.count() > 0) return;\n${x.rows
        .map(
          (r) =>
            `        repository.save(new ${pascal(x.entity)}(${entityFields(x)
              .map((f) => lit(r[f.name]))
              .join(", ")}));`,
        )
        .join("\n")}\n    }\n}`,
  }),
  "spring-boot-test-fixture-generator": fileTool({
    name: "fixture",
    file: (e) => `${e}Fixtures.java`,
    what: ["Spring Boot test fixtures", "ទិន្នន័យតេស្ត Spring Boot"],
    related: ["spring-boot-data-seeder-generator", "junit-test-data-generator", "spring-data-jpa-test-data-generator"],
    render: (x) =>
      `import java.util.List;\n\npublic final class ${pascal(x.entity)}Fixtures {\n    private ${pascal(x.entity)}Fixtures() {}\n\n    public static List<${pascal(x.entity)}> all() {\n        return List.of(\n${indent(
        javaRows(
          x,
          (r) =>
            `new ${pascal(x.entity)}(${entityFields(x)
              .map((f) => lit(r[f.name]))
              .join(", ")})`,
        ),
        12,
      )}\n        );\n    }\n\n    public static ${pascal(x.entity)} first() {\n        return all().get(0);\n    }\n}`,
  }),
  "spring-data-jpa-test-data-generator": fileTool({
    name: "jpa",
    file: (e) => `${e}RepositoryTest.java`,
    what: ["Spring Data JPA test data and a @DataJpaTest", "ទិន្នន័យតេស្ត Spring Data JPA និង @DataJpaTest"],
    related: ["hibernate-test-data-generator", "spring-boot-data-seeder-generator", "junit-test-data-generator"],
    render: (x) =>
      `import static org.assertj.core.api.Assertions.assertThat;\n\nimport org.junit.jupiter.api.Test;\nimport org.springframework.beans.factory.annotation.Autowired;\nimport org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;\n\n@DataJpaTest\nclass ${pascal(x.entity)}RepositoryTest {\n    @Autowired\n    ${pascal(x.entity)}Repository repository;\n\n    @Test\n    void savesSeededRows() {\n${x.rows
        .map(
          (r) =>
            `        repository.save(new ${pascal(x.entity)}(${entityFields(x)
              .map((f) => lit(r[f.name]))
              .join(", ")}));`,
        )
        .join("\n")}\n        assertThat(repository.count()).isEqualTo(${x.rows.length});\n    }\n}`,
  }),
  "hibernate-test-data-generator": fileTool({
    name: "hibernate",
    file: (e) => `${e}HibernateSeed.java`,
    what: ["Hibernate session seed code", "កូដបញ្ចូលទិន្នន័យ Hibernate session"],
    related: ["spring-data-jpa-test-data-generator", "spring-boot-data-seeder-generator", "liquibase-seed-data-generator"],
    render: (x) =>
      `import org.hibernate.Session;\nimport org.hibernate.SessionFactory;\nimport org.hibernate.Transaction;\n\npublic class ${pascal(x.entity)}HibernateSeed {\n    public static void seed(SessionFactory factory) {\n        try (Session session = factory.openSession()) {\n            Transaction tx = session.beginTransaction();\n${x.rows
        .map(
          (r) =>
            `            session.persist(new ${pascal(x.entity)}(${entityFields(x)
              .map((f) => lit(r[f.name]))
              .join(", ")}));`,
        )
        .join("\n")}\n            tx.commit();\n        }\n    }\n}`,
  }),
  "next-js-mock-data-generator": fileTool({
    name: "next",
    file: () => "mock-data.ts",
    what: ["Next.js mock data and an API route", "ទិន្នន័យក្លែង Next.js និង API route"],
    related: ["node-js-mock-data-generator", "typescript-faker-code-generator", "rest-api-mock-data-generator"],
    render: (x) =>
      `// lib/mock-data.ts\nexport interface ${pascal(x.entity)} {\n  id: number;\n${entityFields(x)
        .map((f) => `  ${f.name}: ${tsType(first(x)[f.name])};`)
        .join(
          "\n",
        )}\n}\n\nexport const ${camel(x.entity)}s: ${pascal(x.entity)}[] = ${rowsJson(x)};\n\n// app/api/${snake(x.entity)}s/route.ts\nimport { NextResponse } from "next/server";\nimport { ${camel(x.entity)}s } from "@/lib/mock-data";\n\nexport function GET() {\n  return NextResponse.json(${camel(x.entity)}s);\n}`,
  }),
  "node-js-mock-data-generator": fileTool({
    name: "node",
    file: () => "mock-server.js",
    what: ["a Node.js (Express) mock server with data", "ម៉ាស៊ីនមេក្លែង Node.js (Express) ជាមួយទិន្នន័យ"],
    related: ["next-js-mock-data-generator", "javascript-faker-code-generator", "rest-api-mock-data-generator"],
    render: (x) =>
      `const express = require("express");\nconst app = express();\n\nconst ${camel(x.entity)}s = ${rowsJson(x)};\n\napp.get("/api/${snake(x.entity)}s", (_req, res) => res.json(${camel(x.entity)}s));\napp.get("/api/${snake(x.entity)}s/:id", (req, res) => {\n  const item = ${camel(x.entity)}s.find((r) => String(r.id) === req.params.id);\n  item ? res.json(item) : res.status(404).json({ error: "Not found" });\n});\n\napp.listen(3001, () => console.log("Mock API on http://localhost:3001"));`,
  }),
  "prisma-seed-generator": fileTool({
    name: "prisma",
    file: () => "seed.ts",
    what: ["a Prisma seed script", "ស្គ្រីបបញ្ចូលទិន្នន័យ Prisma"],
    related: ["entity-framework-seed-generator", "typescript-faker-code-generator", "database-seeder-generator"],
    render: (x) =>
      `// prisma/schema.prisma (excerpt)\n/*\n${prismaModel(x)}\n*/\n\n// prisma/seed.ts\nimport { PrismaClient } from "@prisma/client";\n\nconst prisma = new PrismaClient();\n\nasync function main() {\n  await prisma.${camel(x.entity)}.createMany({\n    data: ${indent(
        JSON.stringify(
          x.rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => entityFields(x).some((f) => f.name === k)))),
          null,
          2,
        ),
        4,
      ).trimStart()},\n    skipDuplicates: true,\n  });\n}\n\nmain().finally(() => prisma.$disconnect());`,
  }),
  "django-fixture-generator": fileTool({
    name: "django",
    extra: [{ name: "app", type: "text", default: "shop" }],
    file: () => "fixture.json",
    what: ["a Django fixture (loaddata)", "fixture របស់ Django (loaddata)"],
    related: ["python-faker-code-generator", "pytest-fixture-generator", "database-fixture-generator"],
    render: (x, o) =>
      JSON.stringify(
        x.rows.map((r, i) => ({
          model: `${o.str("app", "shop") || "shop"}.${x.entity.toLowerCase()}`,
          pk: i + 1,
          fields: Object.fromEntries(Object.entries(r).filter(([k]) => entityFields(x).some((f) => f.name === k))),
        })),
        null,
        2,
      ),
  }),
  "laravel-seeder-generator": fileTool({
    name: "laravel",
    file: (e) => `${e}Seeder.php`,
    what: ["a Laravel database seeder", "ឧបករណ៍បញ្ចូលទិន្នន័យ Laravel"],
    related: ["php-faker-code-generator", "database-seeder-generator", "flyway-seed-migration-generator"],
    render: (x) =>
      `<?php\n\nnamespace Database\\Seeders;\n\nuse Illuminate\\Database\\Seeder;\nuse Illuminate\\Support\\Facades\\DB;\n\nclass ${pascal(x.entity)}Seeder extends Seeder\n{\n    public function run(): void\n    {\n        DB::table('${snake(x.entity)}s')->insert([\n${x.rows
        .map(
          (r) =>
            `            [${Object.entries(r)
              .filter(([k]) => entityFields(x).some((f) => f.name === k))
              .map(([k, v]) => `'${k}' => ${lit(v, "php")}`)
              .join(", ")}],`,
        )
        .join("\n")}\n        ]);\n    }\n}`,
  }),
  "entity-framework-seed-generator": fileTool({
    name: "ef",
    file: (e) => `${e}Seed.cs`,
    what: ["Entity Framework HasData seed", "ទិន្នន័យ HasData របស់ Entity Framework"],
    related: ["c-bogus-code-generator", "prisma-seed-generator", "flyway-seed-migration-generator"],
    render: (x) =>
      `using Microsoft.EntityFrameworkCore;\n\npublic static class ${pascal(x.entity)}Seed\n{\n    public static void Seed(ModelBuilder modelBuilder)\n    {\n        modelBuilder.Entity<${pascal(x.entity)}>().HasData(\n${x.rows
        .map(
          (r, i) =>
            `            new ${pascal(x.entity)} { Id = ${i + 1}, ${entityFields(x)
              .map(
                (f) =>
                  `${pascal(f.name)} = ${typeof r[f.name] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(String(r[f.name])) ? `new System.DateTime(${String(r[f.name]).split("-").map(Number).join(", ")})` : typeof r[f.name] === "string" ? J(r[f.name]) : typeof r[f.name] === "number" && !Number.isInteger(r[f.name]) ? `${String(r[f.name])}m` : String(r[f.name])}`,
              )
              .join(", ")} }`,
        )
        .join(",\n")}\n        );\n    }\n}`,
  }),
  "flyway-seed-migration-generator": fileTool({
    name: "flyway",
    file: () => "V2__seed_data.sql",
    extra: [sel("dialect", ["postgresql", "mysql", "sqlserver", "sqlite", "oracle", "mariadb"], "postgresql")],
    what: ["a Flyway seed migration", "migration បញ្ចូលទិន្នន័យ Flyway"],
    related: ["liquibase-seed-data-generator", "sql-test-fixture-generator", "spring-boot-data-seeder-generator"],
    refs: ["flyway", "sqlInsert"],
    render: (x, o) =>
      `-- ${notice("Flyway versioned migration: V2__seed_data.sql\n-- Synthetic test data only. Do not run in production.", "ការផ្លាស់ប្តូរតាមកំណែ Flyway: V2__seed_data.sql\n-- ទិន្នន័យសម្រាប់តែសាកល្បង។ កុំដំណើរការលើប្រព័ន្ធផលិតកម្ម។")}\n${insertSql((o.str("dialect", "postgresql") ?? "postgresql") as "postgresql", `${snake(x.entity)}s`, sqlRows(x), 50)}`,
  }),
  "liquibase-seed-data-generator": fileTool({
    name: "liquibase",
    file: () => "seed-changelog.yaml",
    what: ["a Liquibase seed changelog (YAML)", "changelog បញ្ចូលទិន្នន័យ Liquibase (YAML)"],
    related: ["flyway-seed-migration-generator", "sql-test-fixture-generator", "hibernate-test-data-generator"],
    refs: ["flyway"],
    render: (x) =>
      `databaseChangeLog:\n  - changeSet:\n      id: seed-${snake(x.entity)}s\n      author: data-generators\n      context: test\n      changes:\n        - insert:\n            tableName: ${snake(x.entity)}s\n            columns:\n${x.rows
        .slice(0, 1)
        .flatMap((r) => Object.keys(r).map((k) => `              - column: { name: ${k} }`))
        .join("\n")}\n${x.rows
        .map(
          (r) =>
            `        - insert:\n            tableName: ${snake(x.entity)}s\n            columns:\n${Object.entries(r)
              .map(([k, v]) => `              - column: { name: ${k}, value: ${J(String(v))} }`)
              .join("\n")}`,
        )
        .join("\n")}`,
  }),
  "sql-test-fixture-generator": fileTool({
    name: "sqlfixture",
    file: () => "fixture.sql",
    extra: [sel("dialect", ["postgresql", "mysql", "sqlserver", "sqlite", "oracle", "mariadb"], "postgresql")],
    what: ["SQL test fixtures with cleanup", "ទិន្នន័យតេស្ត SQL មានសម្អាត"],
    related: ["flyway-seed-migration-generator", "liquibase-seed-data-generator", "sql-insert-generator"],
    refs: ["sqlInsert"],
    render: (x, o) =>
      `-- fixture: setup\n${insertSql((o.str("dialect", "postgresql") ?? "postgresql") as "postgresql", `${snake(x.entity)}s`, sqlRows(x), 50)}\n-- fixture: teardown\nDELETE FROM ${snake(x.entity)}s WHERE ${Object.keys(first(x))[0]} IN (${x.rows.map((r) => lit(Object.values(r)[0])).join(", ")});`,
  }),
  "junit-test-data-generator": fileTool({
    name: "junit",
    file: (e) => `${e}DataTest.java`,
    what: ["a JUnit 5 test with parameterized data", "តេស្ត JUnit 5 ជាមួយទិន្នន័យប៉ារ៉ាម៉ែត្រ"],
    related: ["spring-boot-test-fixture-generator", "spring-data-jpa-test-data-generator", "pytest-fixture-generator"],
    render: (x) =>
      `import static org.junit.jupiter.api.Assertions.assertFalse;\n\nimport org.junit.jupiter.params.ParameterizedTest;\nimport org.junit.jupiter.params.provider.CsvSource;\n\nclass ${pascal(x.entity)}DataTest {\n    @ParameterizedTest\n    @CsvSource({\n${x.rows
        .map((r) => `        ${JSON.stringify(Object.values(r).map(csvCell).join(","))}`)
        .join(",\n")}\n    })\n    void rowIsNotBlank(${Object.keys(first(x))
        .map((k) => `String ${camel(k)}`)
        .join(", ")}) {\n        assertFalse(${camel(Object.keys(first(x))[0])}.isBlank());\n    }\n}`,
  }),
  "pytest-fixture-generator": fileTool({
    name: "pytest",
    file: () => "conftest.py",
    what: ["pytest fixtures with data", "fixture pytest ជាមួយទិន្នន័យ"],
    related: ["python-faker-code-generator", "django-fixture-generator", "junit-test-data-generator"],
    render: (x) =>
      `import pytest\n\n${x.entity.toUpperCase()}S = ${pyJson(x.rows)}\n\n\n@pytest.fixture\ndef ${snake(x.entity)}s():\n    return [dict(r) for r in ${x.entity.toUpperCase()}S]\n\n\n@pytest.fixture(params=${x.entity.toUpperCase()}S, ids=lambda r: str(list(r.values())[0]))\ndef ${snake(x.entity)}(request):\n    return dict(request.param)\n\n\ndef test_${snake(x.entity)}_has_values(${snake(x.entity)}):\n    assert all(v is not None for v in ${snake(x.entity)}.values())`,
  }),
  "jest-mock-data-generator": fileTool({
    name: "jest",
    file: (e) => `${e.toLowerCase()}.mock.test.ts`,
    what: ["Jest mock data and a test", "ទិន្នន័យក្លែង Jest និងតេស្ត"],
    related: ["javascript-faker-code-generator", "playwright-test-data-generator", "cypress-test-data-generator"],
    render: (x) =>
      `export const ${camel(x.entity)}s = ${rowsJson(x)};\n\ndescribe("${x.entity} mock data", () => {\n  it("has ${x.rows.length} rows", () => {\n    expect(${camel(x.entity)}s).toHaveLength(${x.rows.length});\n  });\n\n  it("keeps every key on every row", () => {\n    const keys = Object.keys(${camel(x.entity)}s[0]);\n    for (const row of ${camel(x.entity)}s) expect(Object.keys(row)).toEqual(keys);\n  });\n});`,
  }),
  "playwright-test-data-generator": fileTool({
    name: "playwright",
    file: () => "test-data.spec.ts",
    what: ["Playwright fixtures with data", "fixture Playwright ជាមួយទិន្នន័យ"],
    related: ["cypress-test-data-generator", "jest-mock-data-generator", "typescript-faker-code-generator"],
    render: (x) =>
      `import { test as base, expect } from "@playwright/test";\n\nconst ${camel(x.entity)}s = ${rowsJson(x)};\n\nconst test = base.extend<{ ${camel(x.entity)}: (typeof ${camel(x.entity)}s)[number] }>({\n  ${camel(x.entity)}: async ({}, use, info) => {\n    await use(${camel(x.entity)}s[info.workerIndex % ${camel(x.entity)}s.length]);\n  },\n});\n\ntest("uses seeded data", async ({ ${camel(x.entity)} }) => {\n  expect(${camel(x.entity)}).toBeTruthy();\n});`,
  }),
  "cypress-test-data-generator": fileTool({
    name: "cypress",
    file: () => "fixture.cy.json",
    what: ["a Cypress fixture and spec", "fixture Cypress និង spec"],
    related: ["playwright-test-data-generator", "jest-mock-data-generator", "postman-test-data-generator"],
    render: (x) =>
      `// cypress/fixtures/${snake(x.entity)}s.json\n${rowsJson(x)}\n\n// cypress/e2e/${snake(x.entity)}s.cy.js\ndescribe("${x.entity} data", () => {\n  it("loads the fixture", () => {\n    cy.fixture("${snake(x.entity)}s.json").then((rows) => {\n      expect(rows).to.have.length(${x.rows.length});\n    });\n  });\n});`,
  }),
  "postman-test-data-generator": fileTool({
    name: "postman",
    file: () => "data.postman.json",
    what: ["Postman collection data (for the Collection Runner)", "ទិន្នន័យ Postman collection (សម្រាប់ Collection Runner)"],
    related: ["api-request-data-generator", "cypress-test-data-generator", "rest-api-mock-data-generator"],
    render: (x) =>
      JSON.stringify(
        {
          info: { name: `${x.entity} test data`, schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" },
          item: [
            {
              name: `Create ${x.entity}`,
              request: {
                method: "POST",
                header: [{ key: "Content-Type", value: "application/json" }],
                url: { raw: "{{baseUrl}}/api/" + snake(x.entity) + "s" },
                body: { mode: "raw", raw: JSON.stringify(x.rows[0] ?? {}) },
              },
            },
          ],
          variable: [{ key: "baseUrl", value: "https://example.test" }],
          _iterationData: x.rows,
        },
        null,
        2,
      ),
  }),
};
