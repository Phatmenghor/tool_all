/* Framework code generators: Spring Boot, Spring Data JPA, Hibernate, Next.js and Node.js. Output is several files in one text, split by marker lines. */
import { Opts } from "../../shared/opts";
import { normalizeDialect, quoteIdent } from "../../sql/core/dialects";
import { ctxOf, genHeader, ident, qualified } from "../core/codegen";
import { fail } from "../core/errors";
import { opt, selD } from "../core/listops";
import { defineTool, out, type IdOption, type IdTool } from "../core/spec";
import { nanoid as nanoidCode, snowflake, ulid as ulidCode, URL_ALPHABET, TWITTER_EPOCH, type AlgoOpts } from "./code-algos";
import { JS_SPEC, jsEmit } from "./code-script";
import { JAVA_SPEC, javaEmit } from "./code-typed";

const file = (path: string, body: string) => `----- File: ${path} -----\n${body.trimEnd()}\n`;
const files = (list: [string, string][]) => list.map(([p, b]) => file(p, b)).join("\n");
const javaPath = (pkg: string, name: string) => `src/main/java/${pkg.replaceAll(".", "/")}/${name}.java`;
const RFC = "Follows RFC 9562: v7 Unix-epoch time-ordered UUIDs (48-bit millisecond timestamp), v4 random.";
const ID_NOTE = "Generated identifiers are not guaranteed unique; keep a unique constraint on the column.";
const snake = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

const pkgOption = (def: string): IdOption =>
  opt("packageName", "text", ["Java package of the generated classes.", "package Java នៃថ្នាក់ដែលបានបង្កើត។"], { default: def });
const entityOption: IdOption = opt(
  "entityName",
  "text",
  ["Entity class name (a plain Java identifier).", "ឈ្មោះថ្នាក់ entity (identifier Java ធម្មតា)។"],
  { default: "Customer" },
);
const tableOption: IdOption = opt(
  "tableName",
  "text",
  ["Table name; empty uses the entity name in snake_case.", "ឈ្មោះតារាង; ទទេប្រើឈ្មោះ entity ជា snake_case។"],
  { default: "" },
);
const DBS = ["postgresql", "mysql", "mariadb", "sqlserver", "oracle", "h2"] as const;
type Db = (typeof DBS)[number];

function entityNames(o: Opts) {
  const entity = ident("java", o.str("entityName", "Customer", false, null, 100) ?? "Customer", "entityName");
  const table = ident("java", o.str("tableName", "", false, null, 100) || snake(entity), "tableName");
  const pkg = qualified("java", o.str("packageName", "com.example.demo", false, null, 200) ?? "", "packageName");
  return { entity, table, pkg };
}

function javaHelper(pkg: string, className: string, version: "v7" | "v4"): string {
  const o = new Opts({
    style: "function",
    className,
    packageName: pkg,
    functionPrefix: "next",
    includeV4: version === "v4",
    includeV7: version === "v7",
    includeV5: false,
    includeParse: false,
    includeFormat: false,
    source: "jdk",
  });
  return javaEmit(ctxOf("java", o, JAVA_SPEC));
}

const snowflakeJava = (className: string, workerId: number, epoch: number): AlgoOpts => ({
  lang: "java",
  className,
  packageName: "",
  workerId,
  epoch,
  monotonic: true,
  size: 21,
  alphabet: URL_ALPHABET,
});

// ------------------------------------------------------------------------------------------------------------ Spring Boot
function springBoot(o: Opts): string {
  const pkg = qualified("java", o.str("packageName", "com.example.demo", false, null, 200) ?? "", "packageName");
  const cls = ident("java", o.str("className", "AppIdGenerator", false, null, 100) ?? "AppIdGenerator", "className");
  const kind = o.choice("kind", ["uuid-v4", "uuid-v7", "snowflake"] as const, "uuid-v4");
  const controller = o.bool("includeController", true);
  const idPkg = `${pkg}.ids`;
  const list: [string, string][] = [];
  const header = genHeader("java", ["Spring Boot 3 (Java 17+). " + ID_NOTE], kind !== "snowflake");
  if (kind === "snowflake") {
    const worker = o.int("workerId", 0, 0, 1023);
    const a = snowflakeJava(cls, worker, TWITTER_EPOCH);
    list.push([javaPath(idPkg, cls), `package ${idPkg};\n\n${snowflake(a)}`]);
    list.push([
      javaPath(idPkg, "IdConfig"),
      `package ${idPkg};\n\nimport org.springframework.beans.factory.annotation.Value;\nimport org.springframework.context.annotation.Bean;\nimport org.springframework.context.annotation.Configuration;\n\n@Configuration\nclass IdConfig {\n\n    @Bean\n    ${cls} ${low(cls)}(@Value("\${app.id.worker-id:${worker}}") long workerId, @Value("\${app.id.epoch:${TWITTER_EPOCH}}") long epoch) {\n        return new ${cls}(workerId, epoch, System::currentTimeMillis);\n    }\n}`,
    ]);
    list.push([
      "src/main/resources/application.properties",
      `# Every running instance needs its own worker id from 0 to 1023.\napp.id.worker-id=\${WORKER_ID:${worker}}\napp.id.epoch=${TWITTER_EPOCH}`,
    ]);
  } else {
    const v7 = kind === "uuid-v7";
    const body = v7
      ? `package ${idPkg};\n\nimport java.security.SecureRandom;\nimport java.time.Clock;\nimport java.util.UUID;\nimport org.springframework.stereotype.Component;\nimport org.springframework.util.IdGenerator;\n\n/** Time-ordered UUIDs (version 7, RFC 9562 section 5.7). java.util.UUID has no v7 generator. */\n@Component\npublic class ${cls} implements IdGenerator {\n\n    private final SecureRandom random = new SecureRandom();\n    private final Clock clock;\n\n    public ${cls}() {\n        this(Clock.systemUTC());\n    }\n\n    ${cls}(Clock clock) {\n        this.clock = clock;\n    }\n\n    @Override\n    public UUID generateId() {\n        long msb = ((clock.millis() & 0xFFFFFFFFFFFFL) << 16) | 0x7000L | (random.nextInt() & 0x0FFFL);\n        long lsb = (random.nextLong() & 0x3FFFFFFFFFFFFFFFL) | 0x8000000000000000L;\n        return new UUID(msb, lsb);\n    }\n}`
      : `package ${idPkg};\n\nimport java.util.UUID;\nimport org.springframework.stereotype.Component;\nimport org.springframework.util.IdGenerator;\n\n/** Random UUIDs (version 4). Spring's JdkIdGenerator does the same; this bean makes the choice explicit and replaceable. */\n@Component\npublic class ${cls} implements IdGenerator {\n\n    @Override\n    public UUID generateId() {\n        return UUID.randomUUID();\n    }\n}`;
    list.push([javaPath(idPkg, cls), body]);
  }
  if (controller) {
    const snow = kind === "snowflake";
    list.push([
      javaPath(idPkg, "IdController"),
      `package ${idPkg};\n\nimport java.util.Map;\nimport org.springframework.web.bind.annotation.GetMapping;\nimport org.springframework.web.bind.annotation.RequestMapping;\nimport org.springframework.web.bind.annotation.RestController;\n${snow ? "" : "import org.springframework.util.IdGenerator;\n"}\n@RestController\n@RequestMapping("/ids")\nclass IdController {\n\n    private final ${snow ? cls : "IdGenerator"} ids;\n\n    IdController(${snow ? cls : "IdGenerator"} ids) {\n        this.ids = ids;\n    }\n\n    @GetMapping\n    Map<String, String> next() {\n        return Map.of("id", ${snow ? "String.valueOf(ids.nextId())" : "ids.generateId().toString()"}); // 64-bit ids go out as strings: JavaScript numbers lose precision above 2^53\n    }\n}`,
    ]);
  }
  return `${header}\n${files(list)}`;
}

// ---------------------------------------------------------------------------------------------------- Spring Data JPA
const COLUMN_TYPE: Record<Db, string> = {
  postgresql: "uuid",
  mysql: "binary(16)",
  mariadb: "uuid",
  sqlserver: "uniqueidentifier",
  oracle: "raw(16)",
  h2: "uuid",
};
const JDBC: Record<Db, { url: string; note: string }> = {
  postgresql: { url: "jdbc:postgresql://localhost:5432/app", note: "native uuid column" },
  mysql: { url: "jdbc:mysql://localhost:3306/app", note: "Hibernate 6 stores UUID as BINARY(16)" },
  mariadb: { url: "jdbc:mariadb://localhost:3306/app", note: "native UUID column from MariaDB 10.7; older servers need BINARY(16)" },
  sqlserver: {
    url: "jdbc:sqlserver://localhost:1433;databaseName=app;encrypt=true",
    note: "uniqueidentifier column; SQL Server sorts it differently from text order",
  },
  oracle: { url: "jdbc:oracle:thin:@//localhost:1521/FREEPDB1", note: "RAW(16) column" },
  h2: { url: "jdbc:h2:mem:app", note: "native uuid column" },
};
const STRATEGIES = ["generated", "hibernate-time", "hibernate-v7", "assigned-v7"] as const;

function springData(o: Opts): string {
  const { entity, table, pkg } = entityNames(o);
  const strategy = o.choice("idStrategy", STRATEGIES, "generated");
  const db = o.choice("database", DBS, "postgresql");
  const yml = o.choice("configFormat", ["properties", "yml"] as const, "properties") === "yml";
  const repo = o.bool("includeRepository", true);
  const dialect = db === "h2" ? "standard" : normalizeDialect(db);
  const imports = new Set([
    "jakarta.persistence.Column",
    "jakarta.persistence.Entity",
    "jakarta.persistence.Id",
    "jakarta.persistence.Table",
    "java.util.UUID",
  ]);
  let idBlock: string;
  const extra: [string, string][] = [];
  let implementsClause = "";
  let persistable = "";
  if (strategy === "assigned-v7") {
    [
      "jakarta.persistence.PostLoad",
      "jakarta.persistence.PostPersist",
      "jakarta.persistence.Transient",
      "org.springframework.data.domain.Persistable",
    ].forEach((i) => imports.add(i));
    implementsClause = ` implements Persistable<UUID>`;
    idBlock = "    @Id\n    private UUID id;";
    persistable = `\n    @Transient\n    private boolean isNew = true;\n\n    @Override\n    public UUID getId() {\n        return id;\n    }\n\n    @Override\n    public boolean isNew() {\n        return isNew;\n    }\n\n    @PostPersist\n    @PostLoad\n    void markNotNew() {\n        this.isNew = false;\n    }\n`;
    extra.push([javaPath(pkg, "UuidV7"), javaHelper(pkg, "UuidV7", "v7")]);
  } else {
    imports.add("jakarta.persistence.GeneratedValue");
    if (strategy === "generated") {
      imports.add("jakarta.persistence.GenerationType");
      idBlock = "    @Id\n    @GeneratedValue(strategy = GenerationType.UUID)\n    private UUID id;";
    } else {
      imports.add("org.hibernate.annotations.UuidGenerator");
      idBlock = `    @Id\n    @GeneratedValue\n    @UuidGenerator(style = UuidGenerator.Style.${strategy === "hibernate-time" ? "TIME" : "VERSION_7"})\n    private UUID id;`;
    }
  }
  const ctor = strategy === "assigned-v7" ? `        this.id = UuidV7.nextV7();\n        this.name = name;` : "        this.name = name;";
  const entityText = `package ${pkg};\n\n${[...imports]
    .sort()
    .map((i) => `import ${i};`)
    .join(
      "\n",
    )}\n\n@Entity\n@Table(name = "${table}")\npublic class ${entity}${implementsClause} {\n\n${idBlock}\n\n    @Column(nullable = false)\n    private String name;\n${persistable}\n    protected ${entity}() {\n        // required by JPA\n    }\n\n    public ${entity}(String name) {\n${ctor}\n    }\n${persistable ? "" : "\n    public UUID getId() {\n        return id;\n    }\n"}\n    public String getName() {\n        return name;\n    }\n\n    public void setName(String name) {\n        this.name = name;\n    }\n}`;
  const list: [string, string][] = [[javaPath(pkg, entity), entityText]];
  list.push(...extra);
  if (repo)
    list.push([
      javaPath(pkg, `${entity}Repository`),
      `package ${pkg};\n\nimport java.util.UUID;\nimport org.springframework.data.jpa.repository.JpaRepository;\n\npublic interface ${entity}Repository extends JpaRepository<${entity}, UUID> {\n}`,
    ]);
  const cfg = yml
    ? `spring:\n  datasource:\n    url: \${DB_URL:${JDBC[db].url}}\n    username: \${DB_USER}\n    password: \${DB_PASSWORD}\n  jpa:\n    open-in-view: false\n    hibernate:\n      ddl-auto: validate`
    : `spring.datasource.url=\${DB_URL:${JDBC[db].url}}\nspring.datasource.username=\${DB_USER}\nspring.datasource.password=\${DB_PASSWORD}\nspring.jpa.open-in-view=false\nspring.jpa.hibernate.ddl-auto=validate`;
  list.push([
    `src/main/resources/application.${yml ? "yml" : "properties"}`,
    `# Credentials come from the environment (DB_USER, DB_PASSWORD); nothing secret is written here.\n${cfg}`,
  ]);
  list.push([
    "schema.sql (matching table, for review)",
    `-- ${JDBC[db].note}. With ddl-auto=validate the schema must already exist; run the application once with ddl-auto=update on a scratch database to see the exact DDL your Hibernate version creates.\nCREATE TABLE ${quoteIdent(table, dialect)} (\n  ${quoteIdent("id", dialect)} ${COLUMN_TYPE[db]} NOT NULL PRIMARY KEY,\n  ${quoteIdent("name", dialect)} VARCHAR(255) NOT NULL\n);`,
  ]);
  return `${genHeader("java", ["Spring Data JPA with Jakarta Persistence 3.1 (Spring Boot 3, Hibernate 6.2+). " + ID_NOTE, strategy === "hibernate-v7" ? "UuidGenerator.Style.VERSION_7 needs Hibernate 7 or newer." : "GenerationType.UUID needs Jakarta Persistence 3.1 or newer."])}\n${files(list)}`;
}

// ------------------------------------------------------------------------------------------------------------- Hibernate
const HSTYLE = ["random", "time", "version-4", "version-7", "auto"] as const;
const STYLE_ENUM: Record<(typeof HSTYLE)[number], string> = {
  random: "RANDOM",
  time: "TIME",
  "version-4": "VERSION_4",
  "version-7": "VERSION_7",
  auto: "AUTO",
};

function hibernate(o: Opts): string {
  const { entity, table, pkg } = entityNames(o);
  const style = o.choice("style", HSTYLE, "random");
  const mapping = o.choice("mapping", ["annotations", "orm-xml", "hbm-xml"] as const, "annotations");
  const jdbc = o.choice("jdbcType", ["native-uuid", "binary-16", "char-36"] as const, "native-uuid");
  const sqlType = { "native-uuid": "SqlTypes.UUID", "binary-16": "SqlTypes.BINARY", "char-36": "SqlTypes.CHAR" }[jdbc];
  const fqcn = `${pkg}.${entity}`;
  const list: [string, string][] = [];
  const notes = [ID_NOTE];
  if (mapping === "annotations") {
    list.push([
      javaPath(pkg, entity),
      `package ${pkg};\n\nimport jakarta.persistence.Entity;\nimport jakarta.persistence.GeneratedValue;\nimport jakarta.persistence.Id;\nimport jakarta.persistence.Table;\nimport java.util.UUID;\nimport org.hibernate.annotations.JdbcTypeCode;\nimport org.hibernate.annotations.UuidGenerator;\nimport org.hibernate.type.SqlTypes;\n\n@Entity\n@Table(name = "${table}")\npublic class ${entity} {\n\n    @Id\n    @GeneratedValue\n    @UuidGenerator(style = UuidGenerator.Style.${STYLE_ENUM[style]})\n    @JdbcTypeCode(${sqlType})\n    private UUID id;\n\n    public UUID getId() {\n        return id;\n    }\n}`,
    ]);
    list.push([
      "META-INF/persistence.xml",
      `<?xml version="1.0" encoding="UTF-8"?>\n<persistence version="3.1" xmlns="https://jakarta.ee/xml/ns/persistence" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="https://jakarta.ee/xml/ns/persistence https://jakarta.ee/xml/ns/persistence/persistence_3_1.xsd">\n  <persistence-unit name="app">\n    <class>${fqcn}</class>\n    <properties>\n      <property name="hibernate.hbm2ddl.auto" value="validate"/>\n    </properties>\n  </persistence-unit>\n</persistence>`,
    ]);
    notes.push(
      style === "version-4" || style === "version-7"
        ? "Style.VERSION_7 and VERSION_4 need Hibernate 7 or newer; RANDOM and TIME exist since Hibernate 6.2."
        : "UuidGenerator.Style needs Hibernate 6.2 or newer; TIME is the time-based (version 1) style.",
    );
  } else if (mapping === "orm-xml") {
    list.push([
      javaPath(pkg, entity),
      `package ${pkg};\n\nimport java.util.UUID;\n\n/** Plain class: the mapping lives in META-INF/orm.xml. */\npublic class ${entity} {\n\n    private UUID id;\n\n    public UUID getId() {\n        return id;\n    }\n}`,
    ]);
    list.push([
      "META-INF/orm.xml",
      `<?xml version="1.0" encoding="UTF-8"?>\n<entity-mappings xmlns="https://jakarta.ee/xml/ns/persistence/orm" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="https://jakarta.ee/xml/ns/persistence/orm https://jakarta.ee/xml/ns/persistence/orm/orm_3_1.xsd" version="3.1">\n  <entity class="${fqcn}">\n    <table name="${table}"/>\n    <attributes>\n      <id name="id">\n        <generated-value strategy="UUID"/>\n      </id>\n    </attributes>\n  </entity>\n</entity-mappings>`,
    ]);
    notes.push(
      "Standard Jakarta Persistence 3.1 XML: it supports GenerationType UUID only, so the style and jdbcType options apply to the annotation mapping.",
    );
  } else {
    const type = { "native-uuid": "", "binary-16": ' type="uuid-binary"', "char-36": ' type="uuid-char"' }[jdbc];
    list.push([
      javaPath(pkg, entity),
      `package ${pkg};\n\nimport java.util.UUID;\n\npublic class ${entity} {\n\n    private UUID id;\n\n    public UUID getId() {\n        return id;\n    }\n}`,
    ]);
    list.push([
      `${entity}.hbm.xml`,
      `<?xml version="1.0"?>\n<!DOCTYPE hibernate-mapping PUBLIC "-//Hibernate/Hibernate Mapping DTD 3.0//EN" "http://www.hibernate.org/dtd/hibernate-mapping-3.0.dtd">\n<hibernate-mapping package="${pkg}">\n  <class name="${entity}" table="${table}">\n    <id name="id" column="id"${type}>\n      <generator class="uuid2"/>\n    </id>\n  </class>\n</hibernate-mapping>`,
    ]);
    notes.push(
      "hbm.xml is the legacy native mapping format, deprecated in Hibernate 6 and not available in every newer release: check your version, prefer annotations or orm.xml.",
    );
  }
  return `${genHeader("java", notes)}\n${files(list)}`;
}

// -------------------------------------------------------------------------------------------------- Next.js and Node.js
const KINDS_NEXT = ["uuid-v4", "uuid-v7"] as const;

function jsLib(ts: boolean, kind: "uuid-v4" | "uuid-v7" | "uuid-v5", runtime = "node"): string {
  const o = new Opts({
    style: "function",
    runtime,
    source: "native",
    functionPrefix: "uuid",
    includeV4: kind === "uuid-v4",
    includeV7: kind === "uuid-v7",
    includeV5: kind === "uuid-v5",
    includeParse: false,
    includeFormat: false,
  });
  return jsEmit(ctxOf(ts ? "typescript" : "javascript", o, JS_SPEC), ts).replace(/^(\/\/.*\n)+/, "");
}

function nextjs(o: Opts): string {
  const ts = o.choice("language", ["typescript", "javascript"] as const, "typescript") === "typescript";
  const kind = o.choice("kind", KINDS_NEXT, "uuid-v7");
  const route = (o.str("routePath", "api/ids", false, null, 100) ?? "api/ids").replace(/^\/+|\/+$/g, "");
  if (!/^[a-z0-9][a-z0-9_-]*(\/[a-z0-9][a-z0-9_-]*)*$/.test(route))
    fail("invalidIdentifier", { name: route.slice(0, 40), field: "routePath", language: "next.js" });
  const max = o.int("maxCount", 100, 1, 1000);
  const x = ts ? "ts" : "js";
  const T = (t: string) => (ts ? t : "");
  const fn = kind === "uuid-v7" ? "uuidV7" : "uuidV4";
  const list: [string, string][] = [
    [
      `lib/ids.${x}`,
      `// Server only: uses node:crypto, do not import it from a Client Component.\n${jsLib(ts, kind)}\nexport function newId()${T(": string")} {\n  return ${fn}();\n}`,
    ],
    [
      `app/${route}/route.${x}`,
      `import { NextResponse } from "next/server";\nimport { newId } from "@/lib/ids";\n\n// Next.js 14 caches GET handlers unless they are dynamic; ids must never be cached.\nexport const dynamic = "force-dynamic";\n\nconst MAX_COUNT = ${max};\n\nexport function GET(request${T(": Request")}) {\n  const raw = Number.parseInt(new URL(request.url).searchParams.get("count") ?? "1", 10);\n  const count = Math.min(MAX_COUNT, Math.max(1, Number.isNaN(raw) ? 1 : raw));\n  const ids = Array.from({ length: count }, () => newId());\n  return NextResponse.json({ ids }, { headers: { "Cache-Control": "no-store" } });\n}`,
    ],
    [
      `app/actions.${x}`,
      `"use server";\n\nimport { newId } from "@/lib/ids";\n\n// Server Action: callable from forms and Client Components, runs only on the server.\nexport async function createId()${T(": Promise<string>")} {\n  return newId();\n}`,
    ],
  ];
  return `${genHeader("javascript", ["Next.js App Router (Next.js 14 or newer). " + ID_NOTE, 'The "@/" import alias comes from the default create-next-app tsconfig/jsconfig; change it if your project differs.', RFC])}\n${files(list)}`;
}

/** Turns the ES module text this tool generates into CommonJS (only the import and export shapes the templates use). */
export function toCommonJs(code: string): string {
  const names: string[] = [];
  const body = code
    .replace(/^import \{ ([^}]+) \} from "([^"]+)";$/gm, (_, list: string, mod: string) => `const { ${list} } = require("${mod}");`)
    .replace(/^export (?:async )?(?:function|class|const) ([A-Za-z0-9_]+)/gm, (m, name: string) => {
      names.push(name);
      return m.replace(/^export /, "");
    });
  return `${body.trimEnd()}\n\nmodule.exports = { ${names.join(", ")} };\n`;
}

const NODE_KINDS = ["uuid-v4", "uuid-v7", "uuid-v5", "ulid", "nanoid"] as const;

function nodejs(o: Opts): string {
  const lang = o.choice("language", ["javascript", "typescript"] as const, "javascript");
  const ts = lang === "typescript";
  const cjs = !ts && o.choice("moduleSystem", ["esm", "commonjs"] as const, "esm") === "commonjs";
  const kind = o.choice("kind", NODE_KINDS, "uuid-v7");
  const server = o.bool("includeServer", false);
  const x = ts ? "ts" : cjs ? "cjs" : "mjs";
  const a: AlgoOpts = {
    lang,
    className: kind === "ulid" ? "UlidGenerator" : "nanoid",
    packageName: "",
    workerId: 0,
    epoch: 0,
    monotonic: true,
    size: 21,
    alphabet: URL_ALPHABET,
  };
  const T = (t: string) => (ts ? t : "");
  let lib: string;
  if (kind === "ulid") {
    lib = `${ulidCode(a)}\n\nconst generator = new UlidGenerator();\nexport function newId()${T(": string")} {\n  return generator.next();\n}`;
  } else if (kind === "nanoid") {
    lib = `${nanoidCode(a)}\n\nexport function newId()${T(": string")} {\n  return nanoid();\n}`;
  } else {
    lib = `${jsLib(ts, kind)}\nexport function newId()${T(": string")} {\n  return ${kind === "uuid-v4" ? "uuidV4()" : kind === "uuid-v7" ? "uuidV7()" : 'uuidV5(process.env.ID_NAME ?? "example")'};\n}`;
  }
  const header = genHeader(
    "javascript",
    [
      "Node.js 20 or newer. " + ID_NOTE,
      kind === "uuid-v5"
        ? "RFC 9562 v5: SHA-1 name-based, the same name always gives the same UUID."
        : kind.startsWith("uuid")
          ? RFC
          : kind === "ulid"
            ? "ULID specification: 48-bit time, 80 random bits, Crockford base32."
            : "Nano ID style: unbiased mask-and-reject over the alphabet.",
    ],
    kind.startsWith("uuid"),
  );
  const libText = `${header}\n${lib}\n`;
  const list: [string, string][] = [[`ids.${x}`, cjs ? toCommonJs(libText) : libText]];
  if (server) {
    const imp = cjs
      ? 'const { createServer } = require("node:http");\nconst { newId } = require("./ids.cjs");'
      : `import { createServer } from "node:http";\nimport { newId } from "./ids${ts ? "" : ".mjs"}";`;
    list.push([
      `server.${x}`,
      `${imp}\n\nconst MAX_COUNT = 100;\n\ncreateServer((req${T(': import("node:http").IncomingMessage')}, res${T(': import("node:http").ServerResponse')}) => {\n  const url = new URL(req.url ?? "/", "http://localhost");\n  if (req.method !== "GET" || url.pathname !== "/id") {\n    res.writeHead(404).end();\n    return;\n  }\n  const raw = Number.parseInt(url.searchParams.get("count") ?? "1", 10);\n  const count = Math.min(MAX_COUNT, Math.max(1, Number.isNaN(raw) ? 1 : raw));\n  res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });\n  res.end(JSON.stringify({ ids: Array.from({ length: count }, () => newId()) }));\n}).listen(Number(process.env.PORT ?? 3000), "127.0.0.1");`,
    ]);
  }
  return files(list);
}

export const codeFrameworkTools: Record<string, IdTool> = {
  "spring-boot-id-generator-code": defineTool({
    nameKh: "ឧបករណ៍បង្កើតកូដលេខសម្គាល់សម្រាប់ Spring Boot",
    overview: [
      "Writes a Spring Boot ID generator bean (org.springframework.util.IdGenerator for UUID v4 or v7, or a configurable Snowflake generator) with an optional REST endpoint.",
      "សរសេរ bean ម៉ាស៊ីនបង្កើតលេខសម្គាល់ Spring Boot (org.springframework.util.IdGenerator សម្រាប់ UUID v4 ឬ v7 ឬម៉ាស៊ីនបង្កើត Snowflake ដែលកំណត់រចនាសម្ព័ន្ធបាន) ជាមួយ endpoint REST ជាជម្រើស។",
    ],
    use: [
      "you want one replaceable place in a Spring application that creates identifiers instead of calling UUID.randomUUID everywhere.",
      "អ្នកចង់បានទីតាំងតែមួយដែលជំនួសបានក្នុងកម្មវិធី Spring ដែលបង្កើតលេខសម្គាល់ ជំនួសឱ្យការហៅ UUID.randomUUID គ្រប់ទីកន្លែង។",
    ],
    limit: [
      `${ID_NOTE} The Snowflake option needs a distinct worker id per running instance (WORKER_ID); the tool cannot enforce that. Class and package names must be plain Java identifiers.`,
      `${ID_NOTE} ជម្រើស Snowflake ត្រូវការលេខ worker ផ្សេងគ្នាសម្រាប់ instance នីមួយៗ (WORKER_ID); ឧបករណ៍មិនអាចបង្ខំបានទេ។ ឈ្មោះថ្នាក់ និង package ត្រូវជា identifier Java ធម្មតា។`,
    ],
    options: [
      pkgOption("com.example.demo"),
      opt("className", "text", ["Generator class name.", "ឈ្មោះថ្នាក់ម៉ាស៊ីនបង្កើត។"], { default: "AppIdGenerator" }),
      selD("kind", ["uuid-v4", "uuid-v7", "snowflake"], "uuid-v4", ["Which identifier the bean creates.", "លេខសម្គាល់ដែល bean បង្កើត។"]),
      opt(
        "workerId",
        "number",
        [
          "Default worker id for Snowflake (0 to 1023); override with WORKER_ID.",
          "លេខ worker លំនាំដើមសម្រាប់ Snowflake (០ ដល់ ១០២៣); បដិសេធដោយ WORKER_ID។",
        ],
        { default: 0, min: 0, max: 1023 },
      ),
      opt("includeController", "boolean", ["Add a GET /ids endpoint that returns one id.", "បន្ថែម endpoint GET /ids ដែលត្រឡប់លេខសម្គាល់មួយ។"], {
        default: true,
      }),
    ],
    samples: [
      { kind: "uuid-v7" },
      { kind: "snowflake", workerId: 5, packageName: "shop.core", className: "OrderIds", includeController: false },
    ],
    related: ["spring-data-jpa-uuid-configuration-generator", "java-uuid-code-generator", "snowflake-id-generator-code"],
    refs: ["springdata", "rfc9562", "snowflake"],
    run: (o) => out(springBoot(o), "spring-boot-ids.txt", { files: 1 }),
  }),
  "spring-data-jpa-uuid-configuration-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតការកំណត់ UUID សម្រាប់ Spring Data JPA",
    overview: [
      "Writes a Spring Data JPA entity with a UUID primary key (@GeneratedValue(strategy = GenerationType.UUID), Hibernate time or v7 styles, or an application-assigned v7), the repository, datasource configuration for your database and the matching table DDL.",
      "សរសេរ entity Spring Data JPA ដែលមានគន្លឹះចម្បង UUID (@GeneratedValue(strategy = GenerationType.UUID) រចនាបថពេលវេលា ឬ v7 របស់ Hibernate ឬ v7 ដែលកម្មវិធីកំណត់) repository ការកំណត់ datasource សម្រាប់មូលដ្ឋានទិន្នន័យរបស់អ្នក និង DDL តារាងដែលត្រូវគ្នា។",
    ],
    use: [
      "you start a Spring Boot 3 service with UUID keys and want the entity, column type and configuration to agree.",
      "អ្នកចាប់ផ្តើមសេវា Spring Boot 3 ដែលមានគន្លឹះ UUID ហើយចង់ឱ្យ entity ប្រភេទជួរឈរ និងការកំណត់ត្រូវគ្នា។",
    ],
    limit: [
      "Column types follow common Hibernate 6 defaults and can differ by Hibernate and driver version: with ddl-auto=validate run once on a scratch database to compare. Random UUID primary keys fragment B-tree indexes, v7 is kinder. Credentials are read from environment variables, never written.",
      "ប្រភេទជួរឈរតាមលំនាំដើមទូទៅរបស់ Hibernate 6 ហើយអាចខុសតាមកំណែ Hibernate និង driver៖ ជាមួយ ddl-auto=validate ដំណើរការម្តងលើមូលដ្ឋានទិន្នន័យសាកល្បងដើម្បីប្រៀបធៀប។ គន្លឹះចម្បង UUID ចៃដន្យបំបែក B-tree index ដែល v7 ស្រាលជាង។ ព័ត៌មានសម្ងាត់ត្រូវបានអានពីអថេរបរិស្ថាន មិនត្រូវសរសេរទេ។",
    ],
    options: [
      pkgOption("com.example.demo"),
      entityOption,
      tableOption,
      selD("idStrategy", STRATEGIES, "generated", [
        "How the id is created: Jakarta GenerationType.UUID, Hibernate time style, Hibernate 7 version-7 style or assigned by the application (v7).",
        "របៀបបង្កើតលេខសម្គាល់៖ GenerationType.UUID របស់ Jakarta រចនាបថពេលវេលារបស់ Hibernate រចនាបថ v7 របស់ Hibernate 7 ឬកម្មវិធីកំណត់ (v7)។",
      ]),
      selD("database", DBS, "postgresql", ["Database the configuration and DDL target.", "មូលដ្ឋានទិន្នន័យដែលការកំណត់ និង DDL សម្រាប់។"]),
      selD("configFormat", ["properties", "yml"], "properties", [
        "Format of the application configuration file.",
        "ទម្រង់នៃឯកសារកំណត់រចនាសម្ព័ន្ធកម្មវិធី។",
      ]),
      opt("includeRepository", "boolean", ["Also write the JpaRepository interface.", "សរសេរ interface JpaRepository ផងដែរ។"], {
        default: true,
      }),
    ],
    samples: [
      { idStrategy: "generated", database: "postgresql" },
      {
        idStrategy: "assigned-v7",
        database: "mysql",
        entityName: "Order",
        tableName: "orders",
        configFormat: "yml",
        packageName: "shop.orders",
      },
    ],
    related: ["hibernate-uuid-configuration-generator", "spring-boot-id-generator-code", "database-primary-key-reference"],
    refs: ["springdata", "jakartapersistence", "hibernate"],
    run: (o) => out(springData(o), "spring-data-jpa-uuid.txt", { files: 1 }),
  }),
  "hibernate-uuid-configuration-generator": defineTool({
    nameKh: "ឧបករណ៍បង្កើតការកំណត់ UUID សម្រាប់ Hibernate",
    overview: [
      "Writes a Hibernate entity with @UuidGenerator (random, time-based or version styles) and @JdbcTypeCode (native uuid, BINARY(16) or CHAR(36)), plus persistence.xml, or the same mapping as standard orm.xml or legacy hbm.xml.",
      "សរសេរ entity Hibernate ដែលមាន @UuidGenerator (រចនាបថចៃដន្យ តាមពេលវេលា ឬតាមកំណែ) និង @JdbcTypeCode (uuid ដើម BINARY(16) ឬ CHAR(36)) ព្រមទាំង persistence.xml ឬការផ្គូផ្គងដូចគ្នាជា orm.xml ស្តង់ដារ ឬ hbm.xml ចាស់។",
    ],
    use: [
      "you configure Hibernate directly (without Spring Data) and need the UUID generator style and database column type to match.",
      "អ្នកកំណត់ Hibernate ដោយផ្ទាល់ (ដោយគ្មាន Spring Data) ហើយត្រូវការរចនាបថម៉ាស៊ីនបង្កើត UUID និងប្រភេទជួរឈរមូលដ្ឋានទិន្នន័យឱ្យត្រូវគ្នា។",
    ],
    limit: [
      "Style VERSION_4 and VERSION_7 need Hibernate 7; RANDOM and TIME need 6.2. The standard orm.xml supports only GenerationType UUID. hbm.xml is legacy and deprecated; check that your Hibernate version still reads it. Review before use.",
      "រចនាបថ VERSION_4 និង VERSION_7 ត្រូវការ Hibernate 7; RANDOM និង TIME ត្រូវការ 6.2។ orm.xml ស្តង់ដារគាំទ្រតែ GenerationType UUID។ hbm.xml ជាប្រព័ន្ធចាស់ត្រូវបានបដិសេធ; ពិនិត្យថាកំណែ Hibernate របស់អ្នកនៅតែអានវា។ ពិនិត្យមុនប្រើ។",
    ],
    options: [
      pkgOption("com.example.app"),
      entityOption,
      tableOption,
      selD("style", HSTYLE, "random", ["UuidGenerator.Style of the annotation mapping.", "UuidGenerator.Style នៃការផ្គូផ្គង annotation។"]),
      selD("mapping", ["annotations", "orm-xml", "hbm-xml"], "annotations", [
        "Mapping style: annotations, standard orm.xml or legacy hbm.xml.",
        "រចនាបថការផ្គូផ្គង៖ annotation orm.xml ស្តង់ដារ ឬ hbm.xml ចាស់។",
      ]),
      selD("jdbcType", ["native-uuid", "binary-16", "char-36"], "native-uuid", [
        "How the UUID is stored: native uuid, BINARY(16) or CHAR(36) text.",
        "របៀបរក្សាទុក UUID៖ uuid ដើម BINARY(16) ឬអត្ថបទ CHAR(36)។",
      ]),
    ],
    samples: [
      { style: "random", mapping: "annotations" },
      { style: "time", mapping: "orm-xml", jdbcType: "binary-16", entityName: "Invoice", packageName: "shop.billing" },
    ],
    related: ["spring-data-jpa-uuid-configuration-generator", "java-uuid-code-generator", "database-primary-key-reference"],
    refs: ["hibernate", "jakartapersistence", "rfc9562"],
    run: (o) => out(hibernate(o), "hibernate-uuid.txt", { files: 1 }),
  }),
  "nextjs-id-generator-code": defineTool({
    nameKh: "ឧបករណ៍បង្កើតកូដលេខសម្គាល់សម្រាប់ Next.js",
    overview: [
      "Writes a Next.js App Router setup: a server-only lib using node:crypto for UUID v4 or v7, a route handler that returns ids and a Server Action.",
      "សរសេរការរៀបចំ Next.js App Router៖ lib ផ្នែកម៉ាស៊ីនមេដែលប្រើ node:crypto សម្រាប់ UUID v4 ឬ v7 route handler ដែលត្រឡប់លេខសម្គាល់ និង Server Action។",
    ],
    use: [
      "you need an endpoint or a form action in a Next.js app that creates identifiers on the server.",
      "អ្នកត្រូវការ endpoint ឬ form action ក្នុងកម្មវិធី Next.js ដែលបង្កើតលេខសម្គាល់នៅផ្នែកម៉ាស៊ីនមេ។",
    ],
    limit: [
      "The lib uses node:crypto, so it runs in the Node.js runtime and not in the Edge runtime; in the browser use crypto.randomUUID directly (secure contexts only). The route accepts a count capped at your limit; add authentication and rate limits yourself if the endpoint is public.",
      "lib ប្រើ node:crypto ដូច្នេះវាដំណើរការក្នុង runtime Node.js ហើយមិនមែន Edge runtime ទេ; ក្នុងកម្មវិធីរុករកប្រើ crypto.randomUUID ដោយផ្ទាល់ (បរិបទសុវត្ថិភាពតែប៉ុណ្ណោះ)។ route ទទួល count ដែលកំណត់ត្រឹមដែនកំណត់របស់អ្នក; បន្ថែមការផ្ទៀងផ្ទាត់ និងដែនកំណត់អត្រាដោយខ្លួនឯងប្រសិនបើ endpoint ជាសាធារណៈ។",
    ],
    options: [
      selD("language", ["typescript", "javascript"], "typescript", ["Language of the generated files.", "ភាសានៃឯកសារដែលបានបង្កើត។"]),
      selD("kind", KINDS_NEXT, "uuid-v7", ["Identifier the helpers create.", "លេខសម្គាល់ដែលឧបករណ៍ជំនួយបង្កើត។"]),
      opt(
        "routePath",
        "text",
        ["Route folder under app/, lower-case letters, digits, - and _ separated by /.", "ថតផ្លូវក្រោម app/ អក្សរតូច ខ្ទង់ - និង _ ខណ្ឌដោយ /។"],
        { default: "api/ids" },
      ),
      opt("maxCount", "number", ["Largest count the route will return per request.", "ចំនួនធំបំផុតដែល route ត្រឡប់ក្នុងមួយសំណើ។"], {
        default: 100,
        min: 1,
        max: 1000,
      }),
    ],
    samples: [
      { language: "typescript", kind: "uuid-v7" },
      { language: "javascript", kind: "uuid-v4", routePath: "api/v1/new-id", maxCount: 10 },
    ],
    related: ["nodejs-id-generator-code", "typescript-uuid-code-generator", "uuid-v7-generator"],
    refs: ["nextjs", "nodecrypto", "rfc9562"],
    run: (o) => out(nextjs(o), "nextjs-ids.txt", { files: 3 }),
  }),
  "nodejs-id-generator-code": defineTool({
    nameKh: "ឧបករណ៍បង្កើតកូដលេខសម្គាល់សម្រាប់ Node.js",
    overview: [
      "Writes a Node.js module (ES module, CommonJS or TypeScript) that creates UUID v4, v7, v5, ULID or Nano ID with node:crypto only, plus an optional dependency-free HTTP server.",
      "សរសេរម៉ូឌុល Node.js (ES module CommonJS ឬ TypeScript) ដែលបង្កើត UUID v4 v7 v5 ULID ឬ Nano ID ដោយប្រើតែ node:crypto ព្រមទាំងម៉ាស៊ីនមេ HTTP ដែលគ្មាន dependency ជាជម្រើស។",
    ],
    use: [
      "you add identifiers to a Node.js service or script and want no extra npm packages.",
      "អ្នកបន្ថែមលេខសម្គាល់ទៅសេវា ឬស្គ្រីប Node.js ហើយមិនចង់បានកញ្ចប់ npm បន្ថែម។",
    ],
    limit: [
      `${ID_NOTE} The v5 helper reads its name from ID_NAME and is deterministic. The optional server binds to 127.0.0.1 and has no authentication.`,
      `${ID_NOTE} ឧបករណ៍ជំនួយ v5 អានឈ្មោះពី ID_NAME ហើយមានលទ្ធផលកំណត់។ ម៉ាស៊ីនមេជម្រើសចងភ្ជាប់ 127.0.0.1 ហើយគ្មានការផ្ទៀងផ្ទាត់។`,
    ],
    options: [
      selD("language", ["javascript", "typescript"], "javascript", ["Language of the generated files.", "ភាសានៃឯកសារដែលបានបង្កើត។"]),
      selD("moduleSystem", ["esm", "commonjs"], "esm", [
        "Module system of the JavaScript output (TypeScript always uses import syntax).",
        "ប្រព័ន្ធម៉ូឌុលនៃលទ្ធផល JavaScript (TypeScript ប្រើវាក្យសម្ព័ន្ធ import ជានិច្ច)។",
      ]),
      selD("kind", NODE_KINDS, "uuid-v7", ["Identifier the module creates.", "លេខសម្គាល់ដែលម៉ូឌុលបង្កើត។"]),
      opt(
        "includeServer",
        "boolean",
        ["Also write a small HTTP server with GET /id?count=.", "សរសេរម៉ាស៊ីនមេ HTTP តូចមួយជាមួយ GET /id?count= ផងដែរ។"],
        { default: false },
      ),
    ],
    samples: [
      { language: "javascript", moduleSystem: "esm", kind: "uuid-v7" },
      { language: "javascript", moduleSystem: "commonjs", kind: "nanoid", includeServer: true },
    ],
    related: ["nextjs-id-generator-code", "javascript-uuid-code-generator", "nano-id-generator-code"],
    refs: ["nodecrypto", "rfc9562", "nanoid"],
    run: (o) => out(nodejs(o), "nodejs-ids.txt", { files: 1 }),
  }),
};
