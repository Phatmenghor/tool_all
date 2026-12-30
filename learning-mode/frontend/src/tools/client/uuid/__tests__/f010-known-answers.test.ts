import { expect, it } from "vitest";
import { UUID_ENGINES } from "..";
import { TextOut } from "../../shared/report";

function run(slug: string, options: Record<string, unknown>) {
  return UUID_ENGINES[slug]({ text: "", options });
}

it.each([
  ["distributed-id-reference", "  4096 PER MILLISECOND  ", "Sequence exhaustion", /wait, error or borrow/],
  ["database-primary-key-reference", "  RAW(16)  ", "UUID column types", /Oracle commonly uses RAW\(16\)/],
  ["unique-id-generation-best-practices", "  PRACTICALLY  ", "Always keep a unique constraint", /retrying with a new value/],
])("%s returns the known reference answer in either locale", async (slug, search, term, description) => {
  const english = await run(slug, { search, locale: "en" });
  expect(english).toMatchObject({ locale: "en", matchCount: 1, matches: [{ term, description }] });
  const khmer = await run(slug, { search, locale: "kh" });
  expect(khmer).toMatchObject({ locale: "kh", matchCount: 1, matches: [{ term, description: /[\u1780-\u17ff]/ }] });
  expect(await run(slug, { search: "f010-no-reference-matches" })).toMatchObject({ matchCount: 0, matches: [] });
});

async function generated(slug: string, options: Record<string, unknown>) {
  const result = await run(slug, { entityName: "AuditEvent", packageName: "org.example.audit", ...options });
  if (!(result instanceof TextOut)) throw new Error("Expected downloadable source");
  return result.text;
}

it("spring-data-jpa-uuid-configuration-generator aligns the PostgreSQL DDL, JPA mapping, and repository", async () => {
  const source = await generated("spring-data-jpa-uuid-configuration-generator", {
    database: "postgresql",
    idStrategy: "generated",
    includeRepository: true,
    configFormat: "yml",
  });
  expect(source).toContain("----- File: src/main/java/org/example/audit/AuditEvent.java -----");
  expect(source).toContain('@Table(name = "audit_event")');
  expect(source).toMatch(/@Id\s+@GeneratedValue\(strategy = GenerationType.UUID\)\s+private UUID id;/);
  expect(source).toContain("extends JpaRepository<AuditEvent, UUID>");
  expect(source).toContain('CREATE TABLE "audit_event" (\n  "id" uuid NOT NULL PRIMARY KEY,');
  expect(source).toContain("ddl-auto: validate");
});

it("hibernate-uuid-configuration-generator maps a binary UUID and registers the same entity", async () => {
  const source = await generated("hibernate-uuid-configuration-generator", {
    mapping: "annotations",
    style: "random",
    jdbcType: "binary-16",
  });
  expect(source).toMatch(
    /@Id\s+@GeneratedValue\s+@UuidGenerator\(style = UuidGenerator.Style.RANDOM\)\s+@JdbcTypeCode\(SqlTypes.BINARY\)\s+private UUID id;/,
  );
  const xml = source.split("----- File: META-INF/persistence.xml -----\n")[1];
  const root = new DOMParser().parseFromString(xml.trim(), "application/xml").documentElement;
  expect(root.namespaceURI).toBe("https://jakarta.ee/xml/ns/persistence");
  expect(root.querySelector("class")?.textContent).toBe("org.example.audit.AuditEvent");
  expect(root.querySelector('property[name="hibernate.hbm2ddl.auto"]')?.getAttribute("value")).toBe("validate");
});
