/* URL Tools: connection URL builders and the JDBC parser. Passwords are percent-encoded, masked by default and always flagged. */
import { Opts } from "../../shared/opts";
import {
  checkHost,
  checkPort,
  COMMON_CONN,
  credEnc,
  dbOpt,
  fmtOpt,
  hostList,
  hostOpt,
  paramList,
  paramsOpt,
  passOpt,
  portOpt,
  queryOf,
  result,
  revealOpt,
  userinfo,
  userOpt,
} from "../core/c-conn";
import { inputD, invalid, opt, selD, tool } from "../core/c-kit";
import type { UrlTool } from "../core/spec";

const read = (o: Opts) => ({
  host: o.str("host", "", true) as string,
  port: o.int("port", null, 1, 65535),
  db: o.str("database", "") ?? "",
  user: o.str("username", "") ?? "",
  pass: o.str("password", "") ?? "",
  params: paramList(o.str("params", "") ?? ""),
});

/** key=value&... with the password shown or masked. */
const kv = (params: [string, string][], user: string, pass: string, sep = "&", userKey = "user", passKey = "password") => {
  const full = [...params, ...(user ? [[userKey, user] as [string, string]] : []), ...(pass ? [[passKey, pass] as [string, string]] : [])];
  const enc = (list: [string, string][], maskPass: boolean) =>
    list.map(([k, v]) => `${credEnc(k)}=${maskPass && k === passKey && v === pass ? "***" : credEnc(v)}`).join(sep);
  return { full: enc(full, false), masked: enc(full, true) };
};
const q = (s: string) => (s ? `?${s}` : "");

const POOL = [
  "Credentials are only encoded and shown; nothing is sent anywhere. A URL with a password in it should be treated as a secret: do not paste it into tickets or chats.",
  "ព័ត៌មានចូលប្រើត្រូវបាន encode និងបង្ហាញប៉ុណ្ណោះ គ្មានអ្វីត្រូវបានផ្ញើទៅកន្លែងណាទេ។ URL ដែលមានពាក្យសម្ងាត់ត្រូវចាត់ទុកជាសម្ងាត់ កុំបិទភ្ជាប់ក្នុង ticket ឬ chat។",
] as const;
const lim = (en: string, kh: string): [string, string] => [`${en} ${POOL[0]}`, `${kh} ${POOL[1]}`];

const dbTool = (d: {
  kh: string;
  ov: [string, string];
  use: [string, string];
  limit: [string, string];
  options: ReturnType<typeof COMMON_CONN>;
  samples: [Record<string, string | number | boolean>, Record<string, string | number | boolean>];
  related: string[];
  refs: string[];
  run: (o: Opts) => Record<string, unknown>;
}): UrlTool =>
  tool({
    kh: d.kh,
    ov: d.ov,
    use: d.use,
    limit: lim(...d.limit),
    options: d.options,
    samples: d.samples,
    related: d.related,
    refs: d.refs,
    sensitive: true,
    run: (o) => d.run(o),
  });

const SECRET = "p@ss:w/rd#1";

const postgres = dbTool({
  kh: "កម្មវិធីបង្កើត PostgreSQL Connection URL",
  ov: [
    "Builds a PostgreSQL connection string as a postgresql:// URI, a jdbc:postgresql:// URL or a libpq key/value string, with several hosts, encoded credentials and extra parameters such as sslmode.",
    "បង្កើត connection string របស់ PostgreSQL ជា URI postgresql:// URL jdbc:postgresql:// ឬខ្សែ key/value របស់ libpq ជាមួយ host ច្រើន ព័ត៌មានចូលប្រើដែល encode និងប៉ារ៉ាម៉ែត្របន្ថែមដូចជា sslmode។",
  ],
  use: [
    "Use it for application config, psql, SQLAlchemy and Spring datasource URLs without hand-escaping special characters in the password.",
    "ប្រើសម្រាប់ config កម្មវិធី psql SQLAlchemy និង URL datasource របស់ Spring ដោយមិនបាច់ escape តួអក្សរពិសេសក្នុងពាក្យសម្ងាត់ដោយដៃ។",
  ],
  limit: [
    "The syntax follows the libpq and pgJDBC documentation. The tool does not connect and cannot tell whether the credentials work.",
    "វាក្យសម្ព័ន្ធតាមឯកសារ libpq និង pgJDBC។ ឧបករណ៍មិនភ្ជាប់ទេ ហើយមិនអាចប្រាប់ថាព័ត៌មានចូលប្រើដំណើរការឬអត់។",
  ],
  options: [...COMMON_CONN(), fmtOpt(["uri", "jdbc", "libpq"], "uri")],
  samples: [
    {
      host: "db.example.com",
      port: 5432,
      database: "appdb",
      username: "app_user",
      password: SECRET,
      params: "sslmode=require",
      format: "uri",
    },
    {
      host: "db1.example.com,db2.example.com:5433",
      database: "appdb",
      username: "app",
      password: "x y",
      params: "targetServerType=primary",
      format: "jdbc",
      reveal: true,
    },
  ],
  related: ["jdbc-url-builder", "mysql-connection-url-builder", "jdbc-url-parser"],
  refs: ["rfc3986"],
  run: (o) => {
    const c = read(o);
    const fmt = o.choice("format", ["uri", "jdbc", "libpq"], "uri");
    const hosts = hostList(c.host, c.port);
    if (fmt === "libpq") {
      const part = (k: string, v: string, mask = false) => `${k}=${mask ? "'***'" : `'${v.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`}`;
      const items = [
        part("host", hosts.map((h) => h.replace(/:\d+$/, "")).join(",")),
        ...(c.port || hosts.some((h) => /:\d+$/.test(h))
          ? [part("port", hosts.map((h) => /:(\d+)$/.exec(h)?.[1] ?? String(c.port ?? 5432)).join(","))]
          : []),
        ...(c.db ? [part("dbname", c.db)] : []),
        ...(c.user ? [part("user", c.user)] : []),
      ];
      const rest = c.params.map(([k, v]) => part(k, v));
      return result(
        o,
        [...items, ...(c.pass ? [part("password", c.pass)] : []), ...rest].join(" "),
        [...items, ...(c.pass ? [part("password", "", true)] : []), ...rest].join(" "),
        { format: fmt },
        !!c.pass,
      );
    }
    if (fmt === "jdbc") {
      const { full, masked } = kv(c.params, c.user, c.pass);
      const base = `jdbc:postgresql://${hosts.join(",")}/${credEnc(c.db)}`;
      return result(o, `${base}${q(full)}`, `${base}${q(masked)}`, { format: fmt }, !!c.pass);
    }
    const ui = userinfo(c.user, c.pass);
    const tail = `${hosts.join(",")}${c.db ? `/${credEnc(c.db)}` : ""}${q(queryOf(c.params))}`;
    return result(o, `postgresql://${ui.full}${tail}`, `postgresql://${ui.masked}${tail}`, { format: fmt }, !!c.pass);
  },
});

const mysqlLike = (scheme: "mysql" | "mariadb", kh: string, port: number, refs: string[], related: string[]) =>
  dbTool({
    kh,
    ov: [
      `Builds a ${scheme === "mysql" ? "MySQL" : "MariaDB"} connection as a ${scheme}:// URI or a jdbc:${scheme}:// URL with encoded credentials, several hosts and driver parameters.`,
      `បង្កើតការតភ្ជាប់ ${scheme === "mysql" ? "MySQL" : "MariaDB"} ជា URI ${scheme}:// ឬ URL jdbc:${scheme}:// ជាមួយព័ត៌មានចូលប្រើដែល encode host ច្រើន និងប៉ារ៉ាម៉ែត្រ driver។`,
    ],
    use: [
      "Use it for application settings, ORMs and Spring datasource configuration.",
      "ប្រើសម្រាប់ការកំណត់កម្មវិធី ORM និងការកំណត់ datasource របស់ Spring។",
    ],
    limit: [
      `${scheme === "mysql" ? "The mysql:// form is the MySQL X DevAPI / common ORM form" : "The mariadb:// form is understood by MariaDB connectors and many ORMs"}, and parameter names differ by driver. The tool does not connect.`,
      `${scheme === "mysql" ? "ទម្រង់ mysql:// ជាទម្រង់ MySQL X DevAPI និង ORM ទូទៅ" : "ទម្រង់ mariadb:// ត្រូវបានយល់ដោយ connector MariaDB និង ORM ជាច្រើន"} ហើយឈ្មោះប៉ារ៉ាម៉ែត្រខុសគ្នាតាម driver។ ឧបករណ៍មិនភ្ជាប់ទេ។`,
    ],
    options: [...COMMON_CONN(), fmtOpt(["uri", "jdbc"], "uri")],
    samples: [
      { host: "db.example.com", port, database: "shop", username: "shop", password: SECRET, params: "charset=utf8mb4", format: "uri" },
      {
        host: "db1.example.com,db2.example.com",
        port,
        database: "shop",
        username: "shop",
        password: "s3cret",
        params: "useSSL=true",
        format: "jdbc",
        reveal: true,
      },
    ],
    related,
    refs,
    run: (o) => {
      const c = read(o);
      const hosts = hostList(c.host, c.port);
      const fmt = o.choice("format", ["uri", "jdbc"], "uri");
      if (fmt === "jdbc") {
        const { full, masked } = kv(c.params, c.user, c.pass);
        const base = `jdbc:${scheme}://${hosts.join(",")}/${credEnc(c.db)}`;
        return result(o, `${base}${q(full)}`, `${base}${q(masked)}`, { format: fmt }, !!c.pass);
      }
      const ui = userinfo(c.user, c.pass);
      const tail = `${hosts.join(",")}${c.db ? `/${credEnc(c.db)}` : ""}${q(queryOf(c.params))}`;
      return result(o, `${scheme}://${ui.full}${tail}`, `${scheme}://${ui.masked}${tail}`, { format: fmt }, !!c.pass);
    },
  });

const mysql = mysqlLike(
  "mysql",
  "កម្មវិធីបង្កើត MySQL Connection URL",
  3306,
  ["rfc3986"],
  ["mariadb-connection-url-builder", "postgresql-connection-url-builder", "jdbc-url-builder"],
);
const mariadb = mysqlLike(
  "mariadb",
  "កម្មវិធីបង្កើត MariaDB Connection URL",
  3306,
  ["rfc3986"],
  ["mysql-connection-url-builder", "postgresql-connection-url-builder", "jdbc-url-builder"],
);

const oracleJdbc = tool({
  kh: "កម្មវិធីបង្កើត Oracle JDBC URL",
  ov: [
    "Builds an Oracle thin JDBC URL for a service name, a SID or a full TNS descriptor, over TCP or TCPS, and shows how to pass the user and password separately.",
    "បង្កើត URL JDBC thin របស់ Oracle សម្រាប់ service name SID ឬ TNS descriptor ពេញលេញ តាម TCP ឬ TCPS ហើយបង្ហាញវិធីផ្តល់ user និង password ដោយឡែក។",
  ],
  use: [
    "Use it because the three Oracle forms (//host:port/service, host:port:SID, descriptor) are easy to confuse.",
    "ប្រើព្រោះទម្រង់ Oracle ទាំងបី (//host:port/service, host:port:SID, descriptor) ងាយច្រលំ។",
  ],
  limit: [
    "The URL itself never contains the password unless you tick the legacy embedded form, which Oracle documents but which leaks secrets into logs. The tool does not connect and does not check that the service or SID exists.",
    "URL ខ្លួនឯងមិនមានពាក្យសម្ងាត់ទេ លុះត្រាតែអ្នកធីកទម្រង់ចាស់ដែលបង្កប់ ដែល Oracle មានឯកសារ ប៉ុន្តែធ្វើឲ្យសម្ងាត់លេចធ្លាយក្នុង log។ ឧបករណ៍មិនភ្ជាប់ ហើយមិនពិនិត្យថា service ឬ SID មានពិតទេ។",
  ],
  sensitive: true,
  options: [
    hostOpt("db.example.com"),
    portOpt(1521),
    dbOpt("ORCLPDB1", true),
    selD("style", ["service", "sid", "tns"], "service", [
      "How the database is named: service name, SID or a TNS descriptor.",
      "វិធីដាក់ឈ្មោះមូលដ្ឋានទិន្នន័យ៖ service name SID ឬ TNS descriptor។",
    ]),
    selD("protocol", ["tcp", "tcps"], "tcp", ["TCP or TCPS (TLS).", "TCP ឬ TCPS (TLS)។"]),
    userOpt("app"),
    passOpt,
    opt(
      "embedCredentials",
      "boolean",
      ["Legacy form jdbc:oracle:thin:user/password@... (not recommended).", "ទម្រង់ចាស់ jdbc:oracle:thin:user/password@... (មិនណែនាំ)។"],
      { default: false },
    ),
    revealOpt,
  ],
  samples: [
    { host: "db.example.com", port: 1521, database: "ORCLPDB1", style: "service", protocol: "tcp", username: "app", password: SECRET },
    {
      host: "db.example.com",
      port: 2484,
      database: "ORCL",
      style: "tns",
      protocol: "tcps",
      username: "app",
      password: "x",
      embedCredentials: true,
    },
  ],
  related: ["jdbc-url-builder", "jdbc-url-parser", "sql-server-connection-url-builder"],
  refs: ["rfc3986"],
  run: (o) => {
    const host = checkHost(o.str("host", "", true) as string);
    const port = checkPort(o.int("port", 1521, 1, 65535));
    const name = o.str("database", "", true) as string;
    if (!/^[A-Za-z0-9_.$#-]{1,128}$/.test(name)) invalid("service name or SID");
    const style = o.choice("style", ["service", "sid", "tns"], "service");
    const proto = o.choice("protocol", ["tcp", "tcps"], "tcp").toUpperCase();
    const user = o.str("username", "") ?? "";
    const pass = o.str("password", "") ?? "";
    const embed = o.bool("embedCredentials");
    const target =
      style === "service" && proto === "TCP"
        ? `//${host}:${port}/${name}`
        : style === "sid" && proto === "TCP"
          ? `${host}:${port}:${name}`
          : `(DESCRIPTION=(ADDRESS=(PROTOCOL=${proto})(HOST=${host})(PORT=${port}))(CONNECT_DATA=(${style === "sid" ? "SID" : "SERVICE_NAME"}=${name})))`;
    const cred = (mask: boolean) => (embed && user ? `${user}${pass ? `/${mask ? "***" : pass}` : ""}` : "");
    const notes = [
      ...(style !== "tns" && proto === "TCPS" ? ["TCPS needs the descriptor form, so the descriptor was used."] : []),
      ...(embed ? ["Credentials embedded in the URL are logged by many tools."] : []),
    ];
    return result(
      o,
      `jdbc:oracle:thin:${cred(false)}@${target}`,
      `jdbc:oracle:thin:${cred(true)}@${target}`,
      {
        username: embed ? undefined : user || undefined,
        passwordParameter:
          embed || !pass ? undefined : "pass it to DriverManager.getConnection(url, user, password) or the datasource, not in the URL",
      },
      !!pass && embed,
      notes,
    );
  },
});

const sqlValue = (v: string) => (/[;{}]/.test(v) ? `{${v.replace(/\}/g, "}}")}}` : v);
const sqlServer = tool({
  kh: "កម្មវិធីបង្កើត SQL Server Connection URL",
  ov: [
    "Builds a SQL Server connection as a JDBC URL (semicolon properties), an ADO.NET connection string or a sqlserver:// URL, with correct quoting of values that contain semicolons or braces.",
    "បង្កើតការតភ្ជាប់ SQL Server ជា URL JDBC (property ញែកដោយ ;) connection string របស់ ADO.NET ឬ URL sqlserver:// ជាមួយការដាក់សញ្ញាសម្រាប់តម្លៃដែលមាន ; ឬ {}។",
  ],
  use: [
    "Use it because SQL Server puts credentials in properties, not in the URL authority, and quoting rules differ by driver.",
    "ប្រើព្រោះ SQL Server ដាក់ព័ត៌មានចូលប្រើក្នុង property មិនមែនក្នុង authority របស់ URL ទេ ហើយច្បាប់ដាក់សញ្ញាខុសគ្នាតាម driver។",
  ],
  limit: [
    "Property names follow the Microsoft JDBC and ADO.NET documentation; named instances are written as host\\instance. The tool does not connect.",
    "ឈ្មោះ property តាមឯកសារ JDBC និង ADO.NET របស់ Microsoft ហើយ named instance សរសេរជា host\\instance។ ឧបករណ៍មិនភ្ជាប់ទេ។",
  ],
  sensitive: true,
  options: [
    hostOpt("db.example.com", ["Host, optionally host\\instance for a named instance.", "Host ឬ host\\instance សម្រាប់ named instance។"]),
    portOpt(),
    dbOpt(),
    userOpt("sa_app"),
    passOpt,
    paramsOpt("encrypt=true\ntrustServerCertificate=false"),
    fmtOpt(["jdbc", "ado", "url"], "jdbc"),
    revealOpt,
  ],
  samples: [
    { host: "db.example.com", port: 1433, database: "Sales", username: "app", password: "p;a}ss", params: "encrypt=true", format: "jdbc" },
    { host: "db.example.com\\SQLEXPRESS", database: "Sales", username: "app", password: "x", format: "ado", reveal: true },
  ],
  related: ["jdbc-url-builder", "jdbc-url-parser", "oracle-jdbc-url-builder"],
  refs: ["rfc3986"],
  run: (o) => {
    const c = read(o);
    const fmt = o.choice("format", ["jdbc", "ado", "url"], "jdbc");
    const [h, inst] = c.host.split("\\");
    const host = checkHost(h);
    if (inst !== undefined && !/^[A-Za-z0-9_$#-]{1,64}$/.test(inst)) invalid("instance name");
    if (fmt === "jdbc") {
      const props = (mask: boolean) =>
        [
          ...(c.db ? [["databaseName", c.db]] : []),
          ...(inst ? [["instanceName", inst]] : []),
          ...(c.user ? [["user", c.user]] : []),
          ...(c.pass ? [["password", mask ? "***" : c.pass]] : []),
          ...c.params,
        ]
          .map(([k, v]) => `${k}=${mask && k === "password" ? "***" : sqlValue(v)}`)
          .join(";");
      const base = `jdbc:sqlserver://${host}${c.port ? `:${c.port}` : ""}`;
      return result(o, `${base};${props(false)}`, `${base};${props(true)}`, { format: fmt }, !!c.pass);
    }
    if (fmt === "ado") {
      const quote = (v: string) => (/[;"']|^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
      const items = (mask: boolean) =>
        [
          ["Server", `${host}${inst ? `\\${inst}` : ""}${c.port ? `,${c.port}` : ""}`],
          ...(c.db ? [["Database", c.db]] : []),
          ...(c.user ? [["User Id", c.user]] : []),
          ...(c.pass ? [["Password", mask ? "***" : c.pass]] : []),
          ...c.params.map(([k, v]) => [k.replace(/^./, (x) => x.toUpperCase()), v]),
        ]
          .map(([k, v]) => `${k}=${quote(v)}`)
          .join(";");
      return result(o, `${items(false)};`, `${items(true)};`, { format: fmt }, !!c.pass);
    }
    const ui = userinfo(c.user, c.pass);
    const params = [...(c.db ? ([["database", c.db]] as [string, string][]) : []), ...c.params];
    const tail = `${host}${c.port ? `:${c.port}` : ""}${inst ? `/${credEnc(inst)}` : ""}${q(queryOf(params))}`;
    return result(o, `sqlserver://${ui.full}${tail}`, `sqlserver://${ui.masked}${tail}`, { format: fmt }, !!c.pass);
  },
});

const mongodb = dbTool({
  kh: "កម្មវិធីបង្កើត MongoDB Connection URI",
  ov: [
    "Builds a mongodb:// or mongodb+srv:// connection string with encoded credentials, a replica set host list and options such as authSource and tls.",
    "បង្កើត connection string mongodb:// ឬ mongodb+srv:// ជាមួយព័ត៌មានចូលប្រើដែល encode បញ្ជី host replica set និងជម្រើសដូចជា authSource និង tls។",
  ],
  use: [
    "Use it for Atlas and self-hosted deployments where an @ or / in the password silently breaks the URI.",
    "ប្រើសម្រាប់ Atlas និង deployment ផ្ទាល់ខ្លួន ដែល @ ឬ / ក្នុងពាក្យសម្ងាត់ធ្វើឲ្យ URI ខូចដោយស្ងៀមស្ងាត់។",
  ],
  limit: [
    "mongodb+srv takes exactly one host name and no port (the SRV record supplies hosts and ports) and turns TLS on by default. Option names are not validated against a driver version.",
    "mongodb+srv ទទួលឈ្មោះ host តែមួយ ហើយគ្មាន port (SRV record ផ្តល់ host និង port) ហើយបើក TLS តាមលំនាំដើម។ ឈ្មោះជម្រើសមិនត្រូវបានផ្ទៀងផ្ទាត់ជាមួយកំណែ driver ទេ។",
  ],
  options: [
    hostOpt("m1.example.com,m2.example.com", [
      "Host or comma-separated replica set hosts (host or host:port).",
      "Host ឬបញ្ជី host replica set ញែកដោយក្បៀស (host ឬ host:port)។",
    ]),
    portOpt(27017),
    dbOpt("admin"),
    userOpt("app"),
    passOpt,
    paramsOpt("replicaSet=rs0\nauthSource=admin"),
    selD("scheme", ["mongodb", "mongodb+srv"], "mongodb", [
      "Plain host list or DNS seed list (SRV).",
      "បញ្ជី host ធម្មតា ឬ DNS seed list (SRV)។",
    ]),
    revealOpt,
  ],
  samples: [
    {
      host: "m1.example.com,m2.example.com",
      port: 27017,
      database: "app",
      username: "app",
      password: SECRET,
      params: "replicaSet=rs0\nauthSource=admin",
      scheme: "mongodb",
    },
    {
      host: "cluster0.abcde.mongodb.net",
      database: "app",
      username: "app",
      password: "x",
      params: "retryWrites=true",
      scheme: "mongodb+srv",
      reveal: true,
    },
  ],
  related: ["redis-connection-url-builder", "postgresql-connection-url-builder", "jdbc-url-parser"],
  refs: ["rfc3986"],
  run: (o) => {
    const c = read(o);
    const srv = o.choice("scheme", ["mongodb", "mongodb+srv"], "mongodb") === "mongodb+srv";
    let hosts: string[];
    if (srv) {
      if (c.host.includes(",") || c.host.includes(":")) invalid("mongodb+srv takes a single host name without a port");
      hosts = [checkHost(c.host)];
    } else hosts = hostList(c.host, c.port);
    const params = srv && !c.params.some(([k]) => k.toLowerCase() === "tls" || k.toLowerCase() === "ssl") ? c.params : c.params;
    const ui = userinfo(c.user, c.pass);
    const tail = `${hosts.join(",")}/${c.db ? credEnc(c.db) : ""}${q(queryOf(params))}`;
    const scheme = srv ? "mongodb+srv" : "mongodb";
    return result(
      o,
      `${scheme}://${ui.full}${tail}`,
      `${scheme}://${ui.masked}${tail}`,
      {},
      !!c.pass,
      srv ? ["mongodb+srv enables TLS by default and reads the hosts from DNS."] : [],
    );
  },
});

const redis = dbTool({
  kh: "កម្មវិធីបង្កើត Redis Connection URL",
  ov: [
    "Builds a redis:// or rediss:// (TLS) URL with the optional ACL user, the password and the database number.",
    "បង្កើត URL redis:// ឬ rediss:// (TLS) ជាមួយ ACL user ស្រេចចិត្ត ពាក្យសម្ងាត់ និងលេខមូលដ្ឋានទិន្នន័យ។",
  ],
  use: [
    "Use it for client libraries and connection strings where the password-only form (:password@) is easy to get wrong.",
    "ប្រើសម្រាប់ client library និង connection string ដែលទម្រង់ពាក្យសម្ងាត់តែមួយ (:password@) ងាយខុស។",
  ],
  limit: [
    "Follows the IANA redis/rediss provisional scheme; clients differ in query parameters such as timeout. The database must be a non-negative integer (Redis Cluster supports only 0).",
    "តាមគ្រោងបណ្តោះអាសន្ន redis/rediss របស់ IANA ហើយ client ខុសគ្នាក្នុងប៉ារ៉ាម៉ែត្រ query ដូចជា timeout។ មូលដ្ឋានទិន្នន័យត្រូវជាចំនួនគត់មិនអវិជ្ជមាន (Redis Cluster គាំទ្រតែ 0)។",
  ],
  options: [
    hostOpt("cache.example.com"),
    portOpt(6379),
    opt("database", "number", ["Database number (0 or more).", "លេខមូលដ្ឋានទិន្នន័យ (0 ឬច្រើនជាង)។"], { default: 0, min: 0, max: 1000 }),
    userOpt(""),
    passOpt,
    paramsOpt(),
    selD("scheme", ["redis", "rediss"], "redis", ["redis for plain TCP, rediss for TLS.", "redis សម្រាប់ TCP ធម្មតា rediss សម្រាប់ TLS។"]),
    revealOpt,
  ],
  samples: [
    { host: "cache.example.com", port: 6379, database: 0, username: "", password: SECRET, scheme: "redis" },
    {
      host: "cache.example.com",
      port: 6380,
      database: 2,
      username: "default",
      password: "x",
      scheme: "rediss",
      params: "timeout=5s",
      reveal: true,
    },
  ],
  related: ["mongodb-connection-uri-builder", "amqp-connection-url-builder", "mqtt-connection-url-builder"],
  refs: ["rfc3986"],
  run: (o) => {
    const host = checkHost(o.str("host", "", true) as string);
    const port = checkPort(o.int("port", 6379, 1, 65535));
    const db = o.int("database", 0, 0, 1000);
    const user = o.str("username", "") ?? "";
    const pass = o.str("password", "") ?? "";
    const scheme = o.choice("scheme", ["redis", "rediss"], "redis");
    const params = paramList(o.str("params", "") ?? "");
    if (user && !pass) invalid("an ACL user needs a password");
    const ui = pass ? userinfo(user, pass) : { full: "", masked: "" };
    const tail = `${host}:${port}${db ? `/${db}` : ""}${q(queryOf(params))}`;
    return result(o, `${scheme}://${ui.full}${tail}`, `${scheme}://${ui.masked}${tail}`, {}, !!pass);
  },
});

const amqp = dbTool({
  kh: "កម្មវិធីបង្កើត AMQP Connection URL",
  ov: [
    "Builds an amqp:// or amqps:// URL for RabbitMQ with the virtual host percent-encoded (the default vhost / becomes %2F).",
    "បង្កើត URL amqp:// ឬ amqps:// សម្រាប់ RabbitMQ ជាមួយ virtual host ដែល percent-encode (vhost លំនាំដើម / ក្លាយជា %2F)។",
  ],
  use: [
    "Use it for Celery, Spring AMQP, Pika and other clients where the vhost slash is a classic mistake.",
    "ប្រើសម្រាប់ Celery, Spring AMQP, Pika និង client ផ្សេងដែល slash របស់ vhost ជាកំហុសធម្មតា។",
  ],
  limit: [
    "Follows the RabbitMQ URI specification. Query parameters such as heartbeat and connection_timeout are driver specific and are passed through unchanged.",
    "តាមការបញ្ជាក់ URI របស់ RabbitMQ។ ប៉ារ៉ាម៉ែត្រ query ដូចជា heartbeat និង connection_timeout អាស្រ័យលើ driver ហើយត្រូវបញ្ជូនបន្តដោយមិនប្តូរ។",
  ],
  options: [
    hostOpt("mq.example.com"),
    portOpt(5672),
    opt("vhost", "text", ["Virtual host; / is the default.", "Virtual host ៖ / ជាលំនាំដើម។"], { default: "/" }),
    userOpt("guest"),
    passOpt,
    paramsOpt(),
    selD("scheme", ["amqp", "amqps"], "amqp", ["amqp or amqps (TLS, port 5671).", "amqp ឬ amqps (TLS, port 5671)។"]),
    revealOpt,
  ],
  samples: [
    { host: "mq.example.com", port: 5672, vhost: "/", username: "guest", password: SECRET, scheme: "amqp" },
    {
      host: "mq.example.com",
      port: 5671,
      vhost: "orders/eu",
      username: "svc",
      password: "x",
      scheme: "amqps",
      params: "heartbeat=30",
      reveal: true,
    },
  ],
  related: ["mqtt-connection-url-builder", "redis-connection-url-builder", "websocket-url-builder"],
  refs: ["rfc3986"],
  run: (o) => {
    const host = checkHost(o.str("host", "", true) as string);
    const scheme = o.choice("scheme", ["amqp", "amqps"], "amqp");
    const port = checkPort(o.int("port", scheme === "amqps" ? 5671 : 5672, 1, 65535));
    const vhost = o.str("vhost", "/") ?? "/";
    const user = o.str("username", "") ?? "";
    const pass = o.str("password", "") ?? "";
    const ui = userinfo(user, pass);
    const tail = `${host}:${port}/${credEnc(vhost)}${q(queryOf(paramList(o.str("params", "") ?? "")))}`;
    return result(o, `${scheme}://${ui.full}${tail}`, `${scheme}://${ui.masked}${tail}`, { virtualHost: vhost }, !!pass);
  },
});

const mqtt = dbTool({
  kh: "កម្មវិធីបង្កើត MQTT Connection URL",
  ov: [
    "Builds an mqtt://, mqtts://, ws:// or wss:// broker URL with optional credentials and the WebSocket path.",
    "បង្កើត URL broker mqtt:// mqtts:// ws:// ឬ wss:// ជាមួយព័ត៌មានចូលប្រើស្រេចចិត្ត និង path របស់ WebSocket។",
  ],
  use: [
    "Use it for MQTT.js, Paho and Mosquitto clients that take a broker URL.",
    "ប្រើសម្រាប់ client MQTT.js, Paho និង Mosquitto ដែលទទួល URL broker។",
  ],
  limit: [
    "MQTT has no official URL scheme: mqtt://, mqtts://, ws:// and wss:// are conventions used by client libraries, and the tool lists the default ports of each (1883, 8883, 80, 443).",
    "MQTT គ្មានគ្រោង URL ផ្លូវការទេ៖ mqtt:// mqtts:// ws:// និង wss:// ជាទម្លាប់ដែល client library ប្រើ ហើយឧបករណ៍រាយ port លំនាំដើមនីមួយៗ (1883, 8883, 80, 443)។",
  ],
  options: [
    hostOpt("broker.example.com"),
    portOpt(),
    opt("path", "text", ["WebSocket path, for example /mqtt (ws and wss only).", "path របស់ WebSocket ឧទាហរណ៍ /mqtt (ws និង wss ប៉ុណ្ណោះ)។"], {
      default: "/mqtt",
    }),
    userOpt(""),
    passOpt,
    selD("scheme", ["mqtt", "mqtts", "ws", "wss"], "mqtt", ["Transport scheme.", "គ្រោងដឹកជញ្ជូន។"]),
    revealOpt,
  ],
  samples: [
    { host: "broker.example.com", username: "dev", password: SECRET, scheme: "mqtts", path: "" },
    { host: "broker.example.com", port: 8084, path: "/mqtt", scheme: "wss", username: "", password: "" },
  ],
  related: ["amqp-connection-url-builder", "websocket-url-builder", "redis-connection-url-builder"],
  refs: ["rfc3986", "rfc6455"],
  run: (o) => {
    const scheme = o.choice("scheme", ["mqtt", "mqtts", "ws", "wss"], "mqtt");
    const host = checkHost(o.str("host", "", true) as string);
    const def = { mqtt: 1883, mqtts: 8883, ws: 80, wss: 443 }[scheme];
    const port = checkPort(o.int("port", def, 1, 65535));
    const path = (scheme.startsWith("ws") ? (o.str("path", "") ?? "") : "").trim();
    if (path && !/^\/[^\s?#]*$/.test(path)) invalid("path");
    const user = o.str("username", "") ?? "";
    const pass = o.str("password", "") ?? "";
    const ui = userinfo(user, pass);
    const tail = `${host}${port === def ? "" : `:${port}`}${path}`;
    return result(o, `${scheme}://${ui.full}${tail}`, `${scheme}://${ui.masked}${tail}`, { defaultPort: def }, !!pass);
  },
});

const ldapEnc = (s: string) => encodeURIComponent(s);
const ldapKeep = (s: string) => s.replace(/%2C/g, ",").replace(/%3D/g, "=").replace(/%28/g, "(").replace(/%29/g, ")").replace(/%2A/g, "*");
const ldap = tool({
  kh: "កម្មវិធីបង្កើត LDAP URL",
  ov: [
    "Builds an RFC 4516 LDAP URL (ldap:// or ldaps://) from host, base DN, attributes, scope and search filter, percent-encoding every part correctly.",
    "បង្កើត LDAP URL តាម RFC 4516 (ldap:// ឬ ldaps://) ពី host base DN attribute scope និង filter ដោយ percent-encode គ្រប់ផ្នែកត្រឹមត្រូវ។",
  ],
  use: [
    "Use it for Spring LDAP, SSSD, Apache and OpenLDAP configuration where commas and equals signs in a DN need care.",
    "ប្រើសម្រាប់ការកំណត់ Spring LDAP, SSSD, Apache និង OpenLDAP ដែលក្បៀស និងសញ្ញាស្មើក្នុង DN ត្រូវការការយកចិត្តទុកដាក់។",
  ],
  limit: [
    "An LDAP URL has no place for a bind DN or password, so none is accepted here: authenticate separately. The DN and filter syntax is not validated against a directory schema.",
    "LDAP URL គ្មានកន្លែងសម្រាប់ bind DN ឬពាក្យសម្ងាត់ទេ ដូច្នេះមិនទទួលទីនេះ៖ ផ្ទៀងផ្ទាត់ដោយឡែក។ វាក្យសម្ព័ន្ធ DN និង filter មិនត្រូវបានផ្ទៀងផ្ទាត់ជាមួយ schema របស់ directory ទេ។",
  ],
  options: [
    hostOpt("ldap.example.com"),
    portOpt(),
    opt("dn", "text", ["Base distinguished name.", "Base distinguished name។"], { default: "ou=people,dc=example,dc=com" }),
    opt("attributes", "text", ["Comma separated attributes, empty for all.", "attribute ញែកដោយក្បៀស ទទេសម្រាប់ទាំងអស់។"], {
      default: "cn,mail",
    }),
    selD("scope", ["", "base", "one", "sub"], "sub", ["Search scope.", "វិសាលភាពស្វែងរក។"]),
    opt("filter", "text", ["Search filter, for example (uid=jdoe).", "filter ស្វែងរក ឧទាហរណ៍ (uid=jdoe)។"], {
      default: "(objectClass=person)",
    }),
    selD("scheme", ["ldap", "ldaps"], "ldap", ["ldap (389) or ldaps (636).", "ldap (389) ឬ ldaps (636)។"]),
  ],
  samples: [
    {
      host: "ldap.example.com",
      dn: "ou=people,dc=example,dc=com",
      attributes: "cn,mail",
      scope: "sub",
      filter: "(uid=jdoe)",
      scheme: "ldap",
    },
    { host: "ldap.example.com", port: 636, dn: "dc=example,dc=com", attributes: "", scope: "base", filter: "", scheme: "ldaps" },
  ],
  related: ["ssh-connection-uri-builder", "postgresql-connection-url-builder", "url-scheme-reference"],
  refs: ["rfc3986"],
  run: (o) => {
    const host = checkHost(o.str("host", "", true) as string);
    const port = checkPort(o.int("port", null, 1, 65535));
    const scheme = o.choice("scheme", ["ldap", "ldaps"], "ldap");
    const dn = o.str("dn", "") ?? "";
    const attrs = (o.str("attributes", "") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const scope = o.choice("scope", ["", "base", "one", "sub"], "sub");
    const filter = o.str("filter", "") ?? "";
    if (filter && (!filter.startsWith("(") || !filter.endsWith(")"))) invalid("filter must be wrapped in parentheses");
    const parts = [dn ? ldapKeep(ldapEnc(dn)) : "", attrs.map(ldapEnc).join(","), scope, filter ? ldapKeep(ldapEnc(filter)) : ""];
    while (parts.length && parts[parts.length - 1] === "") parts.pop();
    const url = `${scheme}://${host}${port ? `:${port}` : ""}${dn || parts.length ? `/${parts.join("?")}` : ""}`;
    return {
      url,
      parts: { dn, attributes: attrs, scope: scope || "base (default)", filter: filter || "(objectClass=*) (default)" },
      warnings: ["An LDAP URL carries no credentials: bind separately."],
    };
  },
});

const jdbcBuilder = tool({
  kh: "កម្មវិធីបង្កើត JDBC URL",
  ov: [
    "Builds a JDBC URL for PostgreSQL, MySQL, MariaDB, Oracle, SQL Server, H2, SQLite, DB2 or HSQLDB and prints the driver class and a Java snippet that keeps the password out of the URL.",
    "បង្កើត URL JDBC សម្រាប់ PostgreSQL, MySQL, MariaDB, Oracle, SQL Server, H2, SQLite, DB2 ឬ HSQLDB ហើយបង្ហាញ driver class និងកូដ Java ដែលរក្សាពាក្យសម្ងាត់ក្រៅ URL។",
  ],
  use: [
    "Use it when you need the exact JDBC prefix, separator and default port of a database.",
    "ប្រើពេលអ្នកត្រូវការ prefix សញ្ញាបំបែក និង port លំនាំដើមពិតប្រាកដរបស់មូលដ្ឋានទិន្នន័យ។",
  ],
  limit: [
    "Covers the common vendors and forms only (for example H2 in-memory, file and TCP). The password is never written into the URL; pass it to DriverManager or the pool. The tool does not load a driver or connect.",
    "គ្របដណ្តប់តែអ្នកលក់ និងទម្រង់ទូទៅប៉ុណ្ណោះ (ឧទាហរណ៍ H2 in-memory file និង TCP)។ ពាក្យសម្ងាត់មិនត្រូវសរសេរក្នុង URL ទេ ផ្តល់វាទៅ DriverManager ឬ pool។ ឧបករណ៍មិនផ្ទុក driver ឬភ្ជាប់ទេ។",
  ],
  options: [
    selD(
      "vendor",
      [
        "postgresql",
        "mysql",
        "mariadb",
        "oracle-service",
        "oracle-sid",
        "sqlserver",
        "h2-mem",
        "h2-file",
        "h2-tcp",
        "sqlite",
        "db2",
        "hsqldb-mem",
      ],
      "postgresql",
      ["Database and form.", "មូលដ្ឋានទិន្នន័យ និងទម្រង់។"],
    ),
    hostOpt("db.example.com"),
    portOpt(),
    dbOpt("appdb", true),
    paramsOpt(),
  ],
  samples: [
    { vendor: "postgresql", host: "db.example.com", port: 5432, database: "appdb", params: "sslmode=require" },
    { vendor: "h2-mem", host: "localhost", database: "testdb", params: "DB_CLOSE_DELAY=-1" },
  ],
  related: ["jdbc-url-parser", "postgresql-connection-url-builder", "oracle-jdbc-url-builder"],
  refs: ["rfc3986"],
  run: (o) => {
    const vendor = o.choice(
      "vendor",
      [
        "postgresql",
        "mysql",
        "mariadb",
        "oracle-service",
        "oracle-sid",
        "sqlserver",
        "h2-mem",
        "h2-file",
        "h2-tcp",
        "sqlite",
        "db2",
        "hsqldb-mem",
      ],
      "postgresql",
    );
    const db = o.str("database", "", true) as string;
    const params = paramList(o.str("params", "") ?? "");
    const needsHost = !["h2-mem", "h2-file", "sqlite", "hsqldb-mem"].includes(vendor);
    const host = needsHost ? checkHost(o.str("host", "", true) as string) : "";
    const P = {
      postgresql: 5432,
      mysql: 3306,
      mariadb: 3306,
      "oracle-service": 1521,
      "oracle-sid": 1521,
      sqlserver: 1433,
      "h2-tcp": 9092,
      db2: 50000,
    } as Record<string, number>;
    const port = checkPort(o.int("port", P[vendor] ?? null, 1, 65535));
    const qs = queryOf(params);
    const semi = params.map(([k, v]) => `${k}=${v}`).join(";");
    const url = {
      postgresql: `jdbc:postgresql://${host}:${port}/${credEnc(db)}${q(qs)}`,
      mysql: `jdbc:mysql://${host}:${port}/${credEnc(db)}${q(qs)}`,
      mariadb: `jdbc:mariadb://${host}:${port}/${credEnc(db)}${q(qs)}`,
      "oracle-service": `jdbc:oracle:thin:@//${host}:${port}/${db}`,
      "oracle-sid": `jdbc:oracle:thin:@${host}:${port}:${db}`,
      sqlserver: `jdbc:sqlserver://${host}:${port};databaseName=${sqlValue(db)}${semi ? `;${semi}` : ""}`,
      "h2-mem": `jdbc:h2:mem:${db}${semi ? `;${semi}` : ""}`,
      "h2-file": `jdbc:h2:file:${db}${semi ? `;${semi}` : ""}`,
      "h2-tcp": `jdbc:h2:tcp://${host}:${port}/${db}${semi ? `;${semi}` : ""}`,
      sqlite: `jdbc:sqlite:${db}`,
      db2: `jdbc:db2://${host}:${port}/${db}${params.length ? `:${params.map(([k, v]) => `${k}=${v};`).join("")}` : ""}`,
      "hsqldb-mem": `jdbc:hsqldb:mem:${db}`,
    }[vendor]!;
    const driver = {
      postgresql: "org.postgresql.Driver",
      mysql: "com.mysql.cj.jdbc.Driver",
      mariadb: "org.mariadb.jdbc.Driver",
      "oracle-service": "oracle.jdbc.OracleDriver",
      "oracle-sid": "oracle.jdbc.OracleDriver",
      sqlserver: "com.microsoft.sqlserver.jdbc.SQLServerDriver",
      "h2-mem": "org.h2.Driver",
      "h2-file": "org.h2.Driver",
      "h2-tcp": "org.h2.Driver",
      sqlite: "org.sqlite.JDBC",
      db2: "com.ibm.db2.jcc.DB2Driver",
      "hsqldb-mem": "org.hsqldb.jdbc.JDBCDriver",
    }[vendor]!;
    return {
      jdbcUrl: url,
      driverClass: driver,
      java: `try (Connection c = DriverManager.getConnection("${url.replace(/"/g, '\\"')}", user, System.getenv("DB_PASSWORD"))) {\n    // use the connection\n}`,
      warnings: ["The password is not part of the URL: read it from a secret store or an environment variable."],
    };
  },
});

const jdbcParser = tool({
  kh: "កម្មវិធីវិភាគ JDBC URL",
  ov: [
    "Splits a JDBC URL into vendor, hosts, ports, database and properties, understanding the slash, semicolon, Oracle SID/service/TNS and H2 forms, and masks any password found.",
    "បំបែក JDBC URL ជា vendor host port មូលដ្ឋានទិន្នន័យ និង property ដោយយល់ទម្រង់ slash semicolon Oracle SID/service/TNS និង H2 ហើយបិទបាំងពាក្យសម្ងាត់ដែលរកឃើញ។",
  ],
  use: [
    "Use it to read an unfamiliar datasource URL or to find a typo before you start the application.",
    "ប្រើដើម្បីអាន URL datasource ដែលមិនធ្លាប់ស្គាល់ ឬរកកំហុសវាយអក្សរមុនចាប់ផ្តើមកម្មវិធី។",
  ],
  limit: [
    "A heuristic parser for the common vendors: JDBC has no single URL grammar, each driver defines its own. Passwords in password= properties or user/password@ are shown as ***.",
    "ឧបករណ៍វិភាគបែប heuristic សម្រាប់អ្នកលក់ទូទៅ៖ JDBC គ្មានវេយ្យាករណ៍ URL តែមួយទេ driver នីមួយៗកំណត់ដោយខ្លួនឯង។ ពាក្យសម្ងាត់ក្នុង property password= ឬ user/password@ ត្រូវបង្ហាញជា ***។",
  ],
  sensitive: true,
  input: true,
  options: [inputD(["JDBC URLs, one per line.", "JDBC URL មួយបន្ទាត់ក្នុងមួយ។"])],
  samples: [
    { input: "jdbc:postgresql://db1:5432,db2:5433/appdb?user=app&password=secret&ssl=true\njdbc:oracle:thin:@//db:1521/ORCLPDB1" },
    {
      input:
        "jdbc:sqlserver://db:1433;databaseName=Sales;user=sa;password={a;b}\njdbc:h2:mem:test;DB_CLOSE_DELAY=-1\njdbc:oracle:thin:scott/tiger@db:1521:XE",
    },
  ],
  related: ["jdbc-url-builder", "oracle-jdbc-url-builder", "jdbc-connection-url-reference"],
  refs: ["rfc3986"],
  run: (o, text) => {
    const results = text
      .split(/\r\n|\r|\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 500)
      .map((l) => {
        if (l.length > 4096) invalid("line too long");
        const m = /^jdbc:([a-z0-9]+)(?::([a-z0-9]+))?:(.*)$/i.exec(l);
        if (!m) return { input: l.slice(0, 200), valid: false, error: "does not start with jdbc:<subprotocol>:" };
        const [, vendor, sub, rest] = m;
        const mask = (s: string) => s.replace(/(password|pwd|passwd)=(\{[^}]*(?:\}\}[^}]*)*\}|[^&;]*)/gi, "$1=***");
        const props: Record<string, string> = {};
        let main = rest;
        let kind = "url";
        const semi = rest.indexOf(";");
        const qi = rest.indexOf("?");
        let propText = "";
        if (vendor === "oracle") {
          kind = sub ?? "thin";
          main = rest.replace(/^([^@/]+)\/([^@]*)@/, "$1/***@");
          const t = /@(.*)$/.exec(rest)?.[1] ?? "";
          const svc = /^\/\/([^:/]+)(?::(\d+))?\/(.+)$/.exec(t);
          const sid = /^([^:/]+):(\d+):(.+)$/.exec(t);
          const tns = /HOST=([^)]+)\).*PORT=(\d+)\).*(?:SERVICE_NAME|SID)=([^)]+)\)/i.exec(t);
          const x = svc ?? sid ?? tns;
          return {
            input: mask(main).length ? `jdbc:${vendor}:${sub}:${main}` : l,
            valid: !!x,
            vendor,
            form: svc ? "service" : sid ? "sid" : tns ? "tns descriptor" : "unknown",
            host: x?.[1] ?? null,
            port: x?.[2] ? Number(x[2]) : null,
            database: x?.[3] ?? null,
            credentialsInUrl: /^[^@/]+\/[^@]*@/.test(rest),
          };
        }
        if (vendor === "h2" || vendor === "hsqldb" || vendor === "sqlite") {
          const [loc, ...ps] = rest.split(";");
          for (const p of ps) {
            const i = p.indexOf("=");
            if (p) props[p.slice(0, i < 0 ? undefined : i)] = i < 0 ? "" : /pass/i.test(p.slice(0, i)) ? "***" : p.slice(i + 1);
          }
          return { input: mask(l), valid: true, vendor, mode: sub ?? "", location: loc, properties: props };
        }
        propText =
          semi >= 0 && (vendor === "sqlserver" || semi < (qi < 0 ? Infinity : qi))
            ? rest.slice(semi + 1)
            : qi >= 0
              ? rest.slice(qi + 1)
              : "";
        main = semi >= 0 && vendor === "sqlserver" ? rest.slice(0, semi) : qi >= 0 ? rest.slice(0, qi) : rest;
        const sep = vendor === "sqlserver" || (semi >= 0 && qi < 0) ? ";" : "&";
        for (const p of propText.split(sep)) {
          if (!p) continue;
          const i = p.indexOf("=");
          const k = i < 0 ? p : p.slice(0, i);
          props[k] = i < 0 ? "" : /^(password|pwd|passwd)$/i.test(k) ? "***" : p.slice(i + 1);
        }
        const am = /^\/\/(.*?)(?:\/(.*))?$/.exec(main);
        const hosts = am
          ? am[1].split(",").map((h) => {
              const hm = /^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/.exec(h);
              return { host: hm?.[1] ?? h, port: hm?.[2] ? Number(hm[2]) : null };
            })
          : [];
        return {
          input: mask(l),
          valid: true,
          vendor,
          hosts,
          database: am?.[2] ? decodeURIComponent(am[2]) : (props.databaseName ?? props.DatabaseName ?? null),
          properties: props,
          kind,
          passwordMasked: /password|pwd/i.test(propText),
        };
      });
    return { count: results.length, results };
  },
});

const ssh = tool({
  kh: "កម្មវិធីបង្កើត SSH Connection URI",
  ov: [
    "Builds an ssh:// URI and the equivalent scp-style address and ssh command for a user, host, port and optional path.",
    "បង្កើត URI ssh:// និងអាសយដ្ឋានបែប scp និងពាក្យបញ្ជា ssh ដែលស្មើគ្នា សម្រាប់ user host port និង path ស្រេចចិត្ត។",
  ],
  use: [
    "Use it to write Git remotes, config files and documentation consistently.",
    "ប្រើដើម្បីសរសេរ Git remote ឯកសារ config និងឯកសារចងក្រងឲ្យស្របគ្នា។",
  ],
  limit: [
    "The ssh URI is only a draft standard (draft-ietf-secsh-scp-sftp-ssh-uri), and it has no place for a password on purpose: use keys or an agent. The scp-style form cannot carry a port.",
    "ssh URI គ្រាន់តែជា draft ស្តង់ដារ (draft-ietf-secsh-scp-sftp-ssh-uri) ហើយមិនមានកន្លែងសម្រាប់ពាក្យសម្ងាត់ដោយចេតនា៖ ប្រើ key ឬ agent។ ទម្រង់បែប scp មិនអាចផ្ទុក port បានទេ។",
  ],
  options: [
    hostOpt("server.example.com"),
    portOpt(22),
    userOpt("deploy"),
    opt("path", "text", ["Remote path.", "path ពីចម្ងាយ។"], { default: "/srv/app" }),
  ],
  samples: [
    { host: "server.example.com", port: 22, username: "deploy", path: "/srv/app" },
    { host: "2001:db8::1", port: 2222, username: "git", path: "team/repo.git" },
  ],
  related: ["sftp-url-builder", "git-ssh-to-https-url-converter", "git-repository-url-converter"],
  refs: ["rfc3986"],
  run: (o) => {
    const host = checkHost(o.str("host", "", true) as string);
    const port = checkPort(o.int("port", 22, 1, 65535));
    const user = o.str("username", "") ?? "";
    const path = o.str("path", "") ?? "";
    const p = path ? (path.startsWith("/") ? path : `/${path}`) : "";
    const enc = p
      .split("/")
      .map((s) => credEnc(s))
      .join("/");
    return {
      uri: `ssh://${user ? `${credEnc(user)}@` : ""}${host}${port === 22 ? "" : `:${port}`}${enc}`,
      scpStyle: port === 22 ? `${user ? `${user}@` : ""}${host}:${path}` : null,
      command: `ssh ${port === 22 ? "" : `-p ${port} `}${user ? `${user}@` : ""}${host.replace(/^\[|\]$/g, "")}`,
      warnings: [
        "No password is placed in an ssh URI: use a key or an agent.",
        ...(port !== 22 ? ["The scp-style form cannot carry a port; use the ssh:// form."] : []),
      ],
    };
  },
});

export const dbProtocolTools: Record<string, UrlTool> = {
  "postgresql-connection-url-builder": postgres,
  "mysql-connection-url-builder": mysql,
  "mariadb-connection-url-builder": mariadb,
  "oracle-jdbc-url-builder": oracleJdbc,
  "sql-server-connection-url-builder": sqlServer,
  "mongodb-connection-uri-builder": mongodb,
  "redis-connection-url-builder": redis,
  "amqp-connection-url-builder": amqp,
  "mqtt-connection-url-builder": mqtt,
  "ldap-url-builder": ldap,
  "jdbc-url-builder": jdbcBuilder,
  "jdbc-url-parser": jdbcParser,
  "ssh-connection-uri-builder": ssh,
};
