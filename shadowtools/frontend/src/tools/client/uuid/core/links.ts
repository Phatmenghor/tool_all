/* Official references by key (tools list the keys in `refs`). Only URLs of long-lived primary sources. */
import type { Pair } from "./spec";

export const LINKS: Record<string, { label: Pair; url: string }> = {
  rfc9562: {
    label: ["RFC 9562: Universally Unique IDentifiers (UUIDs)", "RFC 9562: Universally Unique IDentifiers (UUIDs)"],
    url: "https://www.rfc-editor.org/rfc/rfc9562",
  },
  rfc4122: {
    label: ["RFC 4122 (obsoleted by RFC 9562)", "RFC 4122 (ត្រូវបានជំនួសដោយ RFC 9562)"],
    url: "https://www.rfc-editor.org/rfc/rfc4122",
  },
  guid: {
    label: ["Microsoft Guid structure", "រចនាសម្ព័ន្ធ Guid របស់ Microsoft"],
    url: "https://learn.microsoft.com/en-us/dotnet/api/system.guid",
  },
  ulid: { label: ["ULID specification", "ការបញ្ជាក់ ULID"], url: "https://github.com/ulid/spec" },
  nanoid: { label: ["Nano ID", "Nano ID"], url: "https://github.com/ai/nanoid" },
  snowflake: {
    label: ["Twitter Snowflake (archived)", "Twitter Snowflake (ប័ណ្ណសារ)"],
    url: "https://github.com/twitter-archive/snowflake/tree/snowflake-2010",
  },
  sonyflake: { label: ["Sonyflake", "Sonyflake"], url: "https://github.com/sony/sonyflake" },
  ksuid: { label: ["KSUID", "KSUID"], url: "https://github.com/segmentio/ksuid" },
  cuid: { label: ["CUID (original)", "CUID (ដើម)"], url: "https://github.com/paralleldrive/cuid" },
  cuid2: { label: ["CUID2", "CUID2"], url: "https://github.com/paralleldrive/cuid2" },
  xid: { label: ["XID", "XID"], url: "https://github.com/rs/xid" },
  typeid: { label: ["TypeID specification", "ការបញ្ជាក់ TypeID"], url: "https://github.com/jetify-com/typeid" },
  tsid: { label: ["TSID Creator", "TSID Creator"], url: "https://github.com/f4b6a3/tsid-creator" },
  objectid: { label: ["MongoDB ObjectId", "MongoDB ObjectId"], url: "https://www.mongodb.com/docs/manual/reference/method/ObjectId/" },
  firebase: {
    label: ["Firebase push IDs (blog)", "Firebase push ID (ប្លក់)"],
    url: "https://firebase.googleblog.com/2015/02/the-2120-ways-to-ensure-unique_68.html",
  },
  hashids: { label: ["Hashids", "Hashids"], url: "https://hashids.org/" },
  sqids: { label: ["Sqids", "Sqids"], url: "https://sqids.org/" },
  gs1: {
    label: ["GS1 check digit calculation", "ការគណនាខ្ទង់ត្រួតពិនិត្យ GS1"],
    url: "https://www.gs1.org/services/how-calculate-check-digit-manually",
  },
  isbn: { label: ["International ISBN Agency", "ទីភ្នាក់ងារ ISBN អន្តរជាតិ"], url: "https://www.isbn-international.org/" },
  issn: { label: ["ISSN International Centre", "មជ្ឈមណ្ឌល ISSN អន្តរជាតិ"], url: "https://www.issn.org/" },
  luhn: { label: ["Luhn algorithm", "ក្បួនដោះស្រាយ Luhn"], url: "https://en.wikipedia.org/wiki/Luhn_algorithm" },
  verhoeff: { label: ["Verhoeff algorithm", "ក្បួនដោះស្រាយ Verhoeff"], url: "https://en.wikipedia.org/wiki/Verhoeff_algorithm" },
  damm: { label: ["Damm algorithm", "ក្បួនដោះស្រាយ Damm"], url: "https://en.wikipedia.org/wiki/Damm_algorithm" },
  birthday: { label: ["Birthday problem", "បញ្ហាថ្ងៃកំណើត"], url: "https://en.wikipedia.org/wiki/Birthday_problem" },
  pguuid: {
    label: ["PostgreSQL UUID type", "ប្រភេទ UUID របស់ PostgreSQL"],
    url: "https://www.postgresql.org/docs/current/datatype-uuid.html",
  },
  pgseq: {
    label: ["PostgreSQL sequences", "Sequence របស់ PostgreSQL"],
    url: "https://www.postgresql.org/docs/current/sql-createsequence.html",
  },
  mysql: {
    label: ["MySQL UUID functions", "អនុគមន៍ UUID របស់ MySQL"],
    url: "https://dev.mysql.com/doc/refman/8.4/en/miscellaneous-functions.html",
  },
  mariadb: { label: ["MariaDB UUID data type", "ប្រភេទទិន្នន័យ UUID របស់ MariaDB"], url: "https://mariadb.com/kb/en/uuid-data-type/" },
  oracle: {
    label: ["Oracle SQL reference", "ឯកសារ SQL របស់ Oracle"],
    url: "https://docs.oracle.com/en/database/oracle/oracle-database/23/sqlrf/",
  },
  sqlserver: {
    label: ["SQL Server uniqueidentifier", "uniqueidentifier របស់ SQL Server"],
    url: "https://learn.microsoft.com/en-us/sql/t-sql/data-types/uniqueidentifier-transact-sql",
  },
  sqlite: { label: ["SQLite documentation", "ឯកសារ SQLite"], url: "https://www.sqlite.org/docs.html" },
  redis: { label: ["Redis streams", "Redis streams"], url: "https://redis.io/docs/latest/develop/data-types/streams/" },
  webcrypto: {
    label: ["Web Crypto getRandomValues", "Web Crypto getRandomValues"],
    url: "https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues",
  },
  w3ctrace: { label: ["W3C Trace Context", "W3C Trace Context"], url: "https://www.w3.org/TR/trace-context/" },
  hibernate: { label: ["Hibernate ORM documentation", "ឯកសារ Hibernate ORM"], url: "https://hibernate.org/orm/documentation/" },
  springdata: { label: ["Spring Data JPA", "Spring Data JPA"], url: "https://docs.spring.io/spring-data/jpa/reference/" },
  nextjs: { label: ["Next.js documentation", "ឯកសារ Next.js"], url: "https://nextjs.org/docs" },
  nodecrypto: { label: ["Node.js crypto module", "ម៉ូឌុល crypto របស់ Node.js"], url: "https://nodejs.org/api/crypto.html" },
  nistrandom: { label: ["NIST SP 800-90A random generation", "NIST SP 800-90A"], url: "https://csrc.nist.gov/pubs/sp/800/90/a/r1/final" },
  javauuid: {
    label: ["Java UUID class", "ថ្នាក់ UUID របស់ Java"],
    url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/UUID.html",
  },
  pyuuid: { label: ["Python uuid module", "ម៉ូឌុល uuid របស់ Python"], url: "https://docs.python.org/3/library/uuid.html" },
  nodeuuid: { label: ["uuid package (npm)", "កញ្ចប់ uuid (npm)"], url: "https://www.npmjs.com/package/uuid" },
  kotlinuuid: {
    label: ["Kotlin kotlin.uuid.Uuid", "Kotlin kotlin.uuid.Uuid"],
    url: "https://kotlinlang.org/api/core/kotlin-stdlib/kotlin.uuid/-uuid/",
  },
  googleuuid: { label: ["github.com/google/uuid (Go)", "github.com/google/uuid (Go)"], url: "https://pkg.go.dev/github.com/google/uuid" },
  rustuuid: { label: ["uuid crate (Rust)", "uuid crate (Rust)"], url: "https://docs.rs/uuid" },
  ramseyuuid: { label: ["ramsey/uuid (PHP)", "ramsey/uuid (PHP)"], url: "https://uuid.ramsey.dev/" },
  rubyrandom: { label: ["Ruby SecureRandom", "Ruby SecureRandom"], url: "https://docs.ruby-lang.org/en/master/SecureRandom.html" },
  swiftuuid: {
    label: ["Foundation UUID (Swift)", "Foundation UUID (Swift)"],
    url: "https://developer.apple.com/documentation/foundation/uuid",
  },
  dartuuid: { label: ["uuid package (Dart)", "កញ្ចប់ uuid (Dart)"], url: "https://pub.dev/packages/uuid" },
  uuidcreator: { label: ["uuid-creator (Java)", "uuid-creator (Java)"], url: "https://github.com/f4b6a3/uuid-creator" },
  jakartapersistence: {
    label: ["Jakarta Persistence 3.1", "Jakarta Persistence 3.1"],
    url: "https://jakarta.ee/specifications/persistence/3.1/",
  },
  rfc4648: {
    label: ["RFC 4648: Base16, Base32, Base64 encodings", "RFC 4648: ការអ៊ិនកូដ Base16, Base32, Base64"],
    url: "https://www.rfc-editor.org/rfc/rfc4648",
  },
  rfc5322: {
    label: ["RFC 5322: Internet Message Format (Message-ID)", "RFC 5322: ទម្រង់សារអ៊ីនធឺណិត (Message-ID)"],
    url: "https://www.rfc-editor.org/rfc/rfc5322#section-3.6.4",
  },
  rfc6265: {
    label: ["RFC 6265: HTTP State Management (cookies)", "RFC 6265: ការគ្រប់គ្រងស្ថានភាព HTTP (cookie)"],
    url: "https://www.rfc-editor.org/rfc/rfc6265",
  },
  owaspsession: {
    label: ["OWASP Session Management Cheat Sheet", "OWASP Session Management Cheat Sheet"],
    url: "https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html",
  },
};
