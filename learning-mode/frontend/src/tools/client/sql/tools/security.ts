/* Group 10: Security & Access Control engines (19 tools) — taint heuristics, parameterized queries, Luhn PII, DCL. */
import { ClientToolError } from "../../shared/report";
import { runtimeT } from "@/i18n/runtime";
import { DIALECT_SPECS, quoteIdent, quoteLiteral, quoteQualified } from "../core/dialects";
import { significantTokens, splitSqlStatements, tokenizeSql } from "../core/lexer";
import { destructiveHeader, dialectOpt, fromSqlForm, fromSqlText, getDialect, splitList, sqlText, type SqlTool } from "../core/spec";

function passesLuhn(digits: string): boolean {
  const clean = digits.replace(/\D/g, "");
  if (clean.length < 13 || clean.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = clean.length - 1; i >= 0; i -= 1) {
    let n = Number(clean[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

const PII_PATTERNS: { kind: string; regex: RegExp; validate?: (m: string) => boolean }[] = [
  { kind: "email", regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
  { kind: "credit_card", regex: /\b(?:\d[ -]*?){13,19}\b/g, validate: passesLuhn },
  { kind: "phone", regex: /(?:\+\d{1,3}[ -]?)?(?:\(\d{2,4}\)|\d{2,4})[ -]?\d{3,4}[ -]?\d{3,4}\b/g },
  { kind: "ssn_or_national_id", regex: /\b\d{3}-\d{2}-\d{4}\b/g },
  { kind: "secret_token", regex: /\b(?:sk_live_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|Bearer\s+[A-Za-z0-9._-]{20,})\b/g },
  { kind: "password_literal", regex: /\b(?:PASSWORD|IDENTIFIED\s+BY)\s*'([^']+)'/gi },
];

function evaluatePasswordStrength(pw: string): { score: number; level: string; issues: string[] } {
  if (!pw || pw.startsWith("<"))
    return { score: 0, level: "placeholder", issues: ["Replace placeholder with a strong secret from your vault before running."] };
  const issues: string[] = [];
  if (pw.length < 12) issues.push("Length should be at least 12 characters.");
  if (!/[A-Z]/.test(pw)) issues.push("Add at least one uppercase letter.");
  if (!/[a-z]/.test(pw)) issues.push("Add at least one lowercase letter.");
  if (!/\d/.test(pw)) issues.push("Add at least one digit.");
  if (!/[^A-Za-z0-9]/.test(pw)) issues.push("Add at least one symbol.");
  const score = Math.max(0, 5 - issues.length);
  return { score, level: score >= 5 ? "strong" : score >= 3 ? "moderate" : "weak", issues };
}

export const securityTools: Record<string, SqlTool> = {
  "sql-injection-risk-analyzer": fromSqlText((source) => {
    const findings: { severity: "high" | "medium" | "low"; code: string; message: string; fix: string }[] = [];
    const checks: { test: RegExp; severity: "high" | "medium"; code: string; message: string; fix: string }[] = [
      {
        test: /(?:SELECT|INSERT|UPDATE|DELETE)[\s\S]*?(?:\$\{[^}]+\}|\+\s*[A-Za-z_][\w.]*|%s|\{\d*\})/i,
        severity: "high",
        code: "STRING_INTERPOLATION",
        message: "Dynamic string interpolation or concatenation inside a SQL query string.",
        fix: "Use driver bind parameters ($1, ?, :name, @p) instead of concatenating variables.",
      },
      {
        test: /'\s*OR\s+'?1'?\s*=\s*'?1|'\s*OR\s+TRUE\b|--\s*$/im,
        severity: "high",
        code: "TAUTOLOGY_OR_COMMENT_INJECTION",
        message: "Classic tautology predicate (' OR '1'='1) or trailing comment injection pattern detected.",
        fix: "Reject unparameterized query construction and bind user values as parameters.",
      },
      {
        test: /;\s*(?:DROP|ALTER|TRUNCATE|DELETE|EXEC|EXECUTE|XP_CMDSHELL)\b/i,
        severity: "high",
        code: "STACKED_DESTRUCTIVE_QUERY",
        message: "Stacked query containing a destructive or privileged command after a semicolon.",
        fix: "Disable multi-statement execution in the DB driver and use parameterized queries.",
      },
      {
        test: /\bUNION\s+(?:ALL\s+)?SELECT\b[\s\S]*?(?:information_schema|pg_shadow|pg_user|mysql\.user|sqlite_master)/i,
        severity: "high",
        code: "UNION_METADATA_EXFIL",
        message: "UNION SELECT targeting database catalog/credential tables.",
        fix: "Bind all query inputs and restrict application DB roles to least-privilege schemas.",
      },
      {
        test: /\b(?:EXEC|EXECUTE)\s*\(\s*@|\bEXECUTE\s+IMMEDIATE\b[\s\S]*?\|\|/i,
        severity: "medium",
        code: "DYNAMIC_SQL_EXEC",
        message: "Dynamic SQL execution concatenating variables inside a stored procedure.",
        fix: "Use sp_executesql with typed parameters, PostgreSQL format('%I', ...) + USING, or Oracle BIND variables.",
      },
    ];
    for (const c of checks) {
      if (c.test.test(source)) findings.push({ severity: c.severity, code: c.code, message: c.message, fix: c.fix });
    }
    return {
      analysisMode: "HEURISTIC TAINT/PATTERN ANALYSIS",
      disclaimer: "Heuristic scan of pasted SQL/code snippets. Does not replace full SAST or code review.",
      riskLevel: findings.some((f) => f.severity === "high") ? "high" : findings.length > 0 ? "medium" : "low",
      findingCount: findings.length,
      findings,
    };
  }),

  "sql-parameterized-query-generator": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const driver = opts.choice("driver", ["node-pg", "jdbc", "python-psycopg", "php-pdo", "csharp-npgsql", "go-sql"] as const, "node-pg");
      const tokens = tokenizeSql(source, dialect);
      const params: unknown[] = [];
      let idx = 0;

      const placeholder = (n: number) => {
        if (driver === "node-pg" || driver === "go-sql") return `$${n}`;
        if (driver === "python-psycopg") return "%s";
        if (driver === "php-pdo") return `:p${n}`;
        if (driver === "csharp-npgsql") return `@p${n}`;
        return "?";
      };

      const rewritten = tokens
        .map((tok, i) => {
          const prevSig = tokens
            .slice(0, i)
            .reverse()
            .find((t) => t.kind !== "whitespace");
          const isValuePos =
            prevSig && ["=", "!=", "<>", "<", "<=", ">", ">=", "LIKE", "ILIKE", "IN", "VALUES", ","].includes(prevSig.upper);
          if (isValuePos && (tok.kind === "string" || tok.kind === "number")) {
            idx += 1;
            const raw = tok.kind === "string" ? tok.value.slice(1, -1).replace(/''/g, "'") : Number(tok.value);
            params.push(raw);
            return placeholder(idx);
          }
          return tok.value;
        })
        .join("");

      let snippet: string;
      if (driver === "node-pg") {
        snippet = `const sql = ${JSON.stringify(rewritten)};\nconst params = ${JSON.stringify(params)};\nconst { rows } = await pool.query(sql, params);`;
      } else if (driver === "jdbc") {
        snippet = `String sql = ${JSON.stringify(rewritten)};\ntry (PreparedStatement ps = conn.prepareStatement(sql)) {\n${params.map((p, i) => `  ps.setObject(${i + 1}, ${JSON.stringify(p)});`).join("\n")}\n  try (ResultSet rs = ps.executeQuery()) { /* read rows */ }\n}`;
      } else if (driver === "python-psycopg") {
        snippet = `sql = ${JSON.stringify(rewritten)}\nparams = (${params.map((p) => JSON.stringify(p)).join(", ")}${params.length === 1 ? "," : ""})\ncur.execute(sql, params)`;
      } else if (driver === "php-pdo") {
        snippet = `$stmt = $pdo->prepare(${JSON.stringify(rewritten)});\n$stmt->execute([${params.map((p, i) => `':p${i + 1}' => ${JSON.stringify(p)}`).join(", ")}]);`;
      } else if (driver === "csharp-npgsql") {
        snippet = `await using var cmd = new NpgsqlCommand(${JSON.stringify(rewritten)}, conn);\n${params.map((p, i) => `cmd.Parameters.AddWithValue("p${i + 1}", ${JSON.stringify(p)});`).join("\n")}\nawait using var reader = await cmd.ExecuteReaderAsync();`;
      } else {
        snippet = `rows, err := db.QueryContext(ctx, ${JSON.stringify(rewritten)}${params.length ? ", " + params.map((p) => JSON.stringify(p)).join(", ") : ""})`;
      }

      return {
        driver,
        dialect,
        parameterCount: params.length,
        parameterizedSql: rewritten,
        extractedValues: params,
        driverSnippet: snippet,
      };
    },
    [
      dialectOpt(),
      {
        name: "driver",
        type: "select",
        default: "node-pg",
        options: [
          { value: "node-pg" },
          { value: "jdbc" },
          { value: "python-psycopg" },
          { value: "php-pdo" },
          { value: "csharp-npgsql" },
          { value: "go-sql" },
        ],
      },
    ],
  ),

  "sql-sensitive-data-detector": fromSqlText((source) => {
    const findings: { kind: string; preview: string; offset: number }[] = [];
    for (const p of PII_PATTERNS) {
      p.regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = p.regex.exec(source)) !== null) {
        const val = match[0];
        if (p.validate && !p.validate(val)) continue;
        const preview = val.length > 6 ? `${val.slice(0, 2)}***${val.slice(-2)}` : "***";
        findings.push({ kind: p.kind, preview, offset: match.index });
      }
    }
    return {
      localOnly: true,
      findingCount: findings.length,
      containsSensitiveData: findings.length > 0,
      findings,
    };
  }),

  "sql-sensitive-data-masking": fromSqlText(
    (source, opts) => {
      const replacement = opts.str("maskToken", "[REDACTED]") ?? "[REDACTED]";
      let masked = source;
      let replacements = 0;
      for (const p of PII_PATTERNS) {
        p.regex.lastIndex = 0;
        masked = masked.replace(p.regex, (m) => {
          if (p.validate && !p.validate(m)) return m;
          replacements += 1;
          if (p.kind === "password_literal") return m.replace(/'[^']+'/, `'${replacement}'`);
          return replacement;
        });
      }
      return sqlText(masked, "masked.sql", { replacements, localOnly: true });
    },
    [{ name: "maskToken", type: "text", default: "[REDACTED]" }],
  ),

  "sql-query-security-analyzer": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const slices = splitSqlStatements(source, dialect);
      const findings: { severity: "high" | "medium" | "low"; code: string; statementIndex: number; message: string }[] = [];

      for (const s of slices) {
        const sig = significantTokens(s.tokens);
        const upper = s.text.toUpperCase();
        if (/\bGRANT\s+ALL\b/i.test(upper)) {
          findings.push({
            severity: "high",
            code: "GRANT_ALL",
            statementIndex: s.index,
            message: "GRANT ALL violates least-privilege access control.",
          });
        }
        if (/\bTO\s+PUBLIC\b/i.test(upper) && s.kind === "GRANT") {
          findings.push({
            severity: "high",
            code: "GRANT_PUBLIC",
            statementIndex: s.index,
            message: "Granting privileges to PUBLIC exposes objects to every role.",
          });
        }
        if (/\bSUPERUSER\b|\bWITH\s+GRANT\s+OPTION\b/i.test(upper)) {
          findings.push({
            severity: "high",
            code: "PRIVILEGE_ESCALATION",
            statementIndex: s.index,
            message: "SUPERUSER or WITH GRANT OPTION increases blast radius.",
          });
        }
        if ((s.kind === "DELETE" || s.kind === "UPDATE") && !sig.some((t) => t.upper === "WHERE")) {
          findings.push({
            severity: "high",
            code: "UNBOUNDED_WRITE",
            statementIndex: s.index,
            message: `${s.kind} without WHERE affects all rows.`,
          });
        }
        if (/\b(COPY\s+[\s\S]*?\bPROGRAM|XP_CMDSHELL|LOAD_FILE|INTO\s+OUTFILE|PG_READ_FILE)\b/i.test(upper)) {
          findings.push({
            severity: "high",
            code: "OS_OR_FS_ACCESS",
            statementIndex: s.index,
            message: "Statement invokes filesystem or OS command execution primitives.",
          });
        }
      }
      return {
        analysisMode: "STATIC SECURITY ANALYSIS",
        dialect,
        statementCount: slices.length,
        passed: findings.length === 0,
        findings,
      };
    },
    [dialectOpt()],
  ),

  "sql-destructive-statement-detector": fromSqlText(
    (source, opts) => {
      const dialect = getDialect(opts);
      const slices = splitSqlStatements(source, dialect);
      const destructive: { statementIndex: number; line: number; kind: string; reason: string; preview: string }[] = [];
      for (const s of slices) {
        const sig = significantTokens(s.tokens);
        if (s.kind === "DROP") {
          destructive.push({
            statementIndex: s.index,
            line: s.startLine,
            kind: "DROP",
            reason: "Permanently removes schema object and data.",
            preview: s.text.slice(0, 100),
          });
        } else if (s.kind === "TRUNCATE") {
          destructive.push({
            statementIndex: s.index,
            line: s.startLine,
            kind: "TRUNCATE",
            reason: "Removes all rows from table immediately.",
            preview: s.text.slice(0, 100),
          });
        } else if ((s.kind === "DELETE" || s.kind === "UPDATE") && !sig.some((t) => t.upper === "WHERE")) {
          destructive.push({
            statementIndex: s.index,
            line: s.startLine,
            kind: `${s.kind} (NO WHERE)`,
            reason: `${s.kind} without WHERE modifies every row.`,
            preview: s.text.slice(0, 100),
          });
        } else if (s.kind === "ALTER" && sig.some((t, i) => t.upper === "DROP" && i > 0)) {
          destructive.push({
            statementIndex: s.index,
            line: s.startLine,
            kind: "ALTER DROP",
            reason: "Drops column or constraint, potentially losing data.",
            preview: s.text.slice(0, 100),
          });
        }
      }
      return {
        dialect,
        statementCount: slices.length,
        hasDestructiveStatements: destructive.length > 0,
        destructiveCount: destructive.length,
        destructiveStatements: destructive,
      };
    },
    [dialectOpt()],
  ),

  "sql-create-user-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const username = opts.str("username", "app_service") ?? "app_service";
      const password = opts.str("password", "<STRONG_PASSWORD_FROM_VAULT>") ?? "<STRONG_PASSWORD_FROM_VAULT>";
      const host = opts.str("host", "10.0.%") ?? "10.0.%";
      const strength = evaluatePasswordStrength(password);
      const qUser = quoteIdent(username, dialect);
      const qPass = quoteLiteral(password, dialect);

      let sql: string;
      if (dialect === "postgresql") {
        sql = `CREATE ROLE ${qUser} WITH LOGIN PASSWORD ${qPass} NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;`;
      } else if (dialect === "mysql" || dialect === "mariadb") {
        sql = `CREATE USER ${quoteLiteral(username, dialect)}@${quoteLiteral(host, dialect)} IDENTIFIED BY ${qPass}\n  REQUIRE SSL;`;
      } else if (dialect === "sqlserver") {
        sql = `CREATE LOGIN ${qUser} WITH PASSWORD = ${qPass}, CHECK_POLICY = ON, CHECK_EXPIRATION = ON;\nCREATE USER ${qUser} FOR LOGIN ${qUser};`;
      } else if (dialect === "oracle") {
        sql = `CREATE USER ${qUser} IDENTIFIED BY ${qPass};\nGRANT CREATE SESSION TO ${qUser};`;
      } else {
        sql = `-- ${DIALECT_SPECS[dialect].label} relies on OS/file permissions rather than CREATE USER.`;
      }
      return sqlText(
        `-- Password check: ${strength.level} (${strength.issues.join(" ") || "meets baseline policy"})\n-- Credentials are never logged or persisted.\n${sql}`,
        "create-user.sql",
        {
          dialect,
          passwordStrength: strength.level,
        },
      );
    },
    [
      dialectOpt(),
      { name: "username", type: "text", default: "app_service", required: true },
      { name: "password", type: "password", default: "<STRONG_PASSWORD_FROM_VAULT>" },
      { name: "host", type: "text", default: "10.0.%" },
    ],
  ),

  "sql-alter-user-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const username = opts.str("username", "app_service") ?? "app_service";
      const action = opts.choice("action", ["ROTATE_PASSWORD", "LOCK_ACCOUNT", "UNLOCK_ACCOUNT"] as const, "ROTATE_PASSWORD");
      const newPassword = opts.str("newPassword", "<NEW_STRONG_PASSWORD>") ?? "<NEW_STRONG_PASSWORD>";
      const qUser = quoteIdent(username, dialect);
      const qPass = quoteLiteral(newPassword, dialect);

      let sql: string;
      if (action === "ROTATE_PASSWORD") {
        if (dialect === "postgresql") sql = `ALTER ROLE ${qUser} WITH PASSWORD ${qPass};`;
        else if (dialect === "mysql" || dialect === "mariadb")
          sql = `ALTER USER ${quoteLiteral(username, dialect)}@'%' IDENTIFIED BY ${qPass};`;
        else if (dialect === "sqlserver") sql = `ALTER LOGIN ${qUser} WITH PASSWORD = ${qPass};`;
        else if (dialect === "oracle") sql = `ALTER USER ${qUser} IDENTIFIED BY ${qPass};`;
        else sql = `-- Password rotation is not applicable in ${DIALECT_SPECS[dialect].label}.`;
      } else if (action === "LOCK_ACCOUNT") {
        if (dialect === "postgresql") sql = `ALTER ROLE ${qUser} NOLOGIN;`;
        else if (dialect === "mysql" || dialect === "mariadb") sql = `ALTER USER ${quoteLiteral(username, dialect)}@'%' ACCOUNT LOCK;`;
        else if (dialect === "sqlserver") sql = `ALTER LOGIN ${qUser} DISABLE;`;
        else if (dialect === "oracle") sql = `ALTER USER ${qUser} ACCOUNT LOCK;`;
        else sql = `-- Account locking is not applicable in ${DIALECT_SPECS[dialect].label}.`;
      } else {
        if (dialect === "postgresql") sql = `ALTER ROLE ${qUser} LOGIN;`;
        else if (dialect === "mysql" || dialect === "mariadb") sql = `ALTER USER ${quoteLiteral(username, dialect)}@'%' ACCOUNT UNLOCK;`;
        else if (dialect === "sqlserver") sql = `ALTER LOGIN ${qUser} ENABLE;`;
        else if (dialect === "oracle") sql = `ALTER USER ${qUser} ACCOUNT UNLOCK;`;
        else sql = `-- Account unlocking is not applicable in ${DIALECT_SPECS[dialect].label}.`;
      }
      return sqlText(sql, "alter-user.sql", { dialect, action });
    },
    [
      dialectOpt(),
      { name: "username", type: "text", default: "app_service", required: true },
      {
        name: "action",
        type: "select",
        default: "ROTATE_PASSWORD",
        options: [{ value: "ROTATE_PASSWORD" }, { value: "LOCK_ACCOUNT" }, { value: "UNLOCK_ACCOUNT" }],
      },
      { name: "newPassword", type: "password", default: "<NEW_STRONG_PASSWORD>" },
    ],
  ),

  "sql-drop-user-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const username = opts.str("username", "departed_user") ?? "departed_user";
      const qUser = quoteIdent(username, dialect);
      const header = destructiveHeader("DROP USER", username);
      let stmt: string;
      if (dialect === "postgresql")
        stmt = `-- Reassign owned objects first if needed: REASSIGN OWNED BY ${qUser} TO postgres;\nDROP ROLE IF EXISTS ${qUser};`;
      else if (dialect === "mysql" || dialect === "mariadb") stmt = `DROP USER IF EXISTS ${quoteLiteral(username, dialect)}@'%';`;
      else if (dialect === "sqlserver") stmt = `DROP USER IF EXISTS ${qUser};\nDROP LOGIN ${qUser};`;
      else if (dialect === "oracle") stmt = `DROP USER ${qUser} CASCADE;`;
      else stmt = `-- ${DIALECT_SPECS[dialect].label} does not use database user accounts.`;
      return sqlText(`${header}${stmt}`, "drop-user.sql", { dialect, destructive: true });
    },
    [dialectOpt(), { name: "username", type: "text", default: "departed_user", required: true }],
  ),

  "sql-create-role-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const roleName = opts.str("roleName", "app_analyst") ?? "app_analyst";
      const qRole = quoteIdent(roleName, dialect);
      const sql =
        dialect === "postgresql"
          ? `CREATE ROLE ${qRole} NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;`
          : dialect === "sqlite"
            ? `-- SQLite does not support CREATE ROLE.`
            : `CREATE ROLE ${dialect === "mysql" || dialect === "mariadb" ? "IF NOT EXISTS " : ""}${qRole};`;
      return sqlText(sql, "create-role.sql", { dialect, roleName });
    },
    [dialectOpt(), { name: "roleName", type: "text", default: "app_analyst", required: true }],
  ),

  "sql-drop-role-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const roleName = opts.str("roleName", "legacy_role") ?? "legacy_role";
      const qRole = quoteIdent(roleName, dialect);
      const header = destructiveHeader("DROP ROLE", roleName);
      const stmt =
        dialect === "sqlite"
          ? `-- SQLite does not support roles.`
          : `DROP ROLE ${DIALECT_SPECS[dialect].supportsIfExists ? "IF EXISTS " : ""}${qRole};`;
      return sqlText(`${header}${stmt}`, "drop-role.sql", { dialect, destructive: true });
    },
    [dialectOpt(), { name: "roleName", type: "text", default: "legacy_role", required: true }],
  ),

  "sql-grant-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const principal = opts.str("principal", "app_service") ?? "app_service";
      const target = opts.str("targetObject", "orders") ?? "orders";
      const privileges = splitList(opts.str("privileges", "SELECT, INSERT, UPDATE"), ["SELECT"]).map((p) => p.toUpperCase());
      const allowed = new Set(["SELECT", "INSERT", "UPDATE", "DELETE", "REFERENCES", "EXECUTE", "USAGE", "ALL"]);
      const safePrivs = privileges.filter((p) => allowed.has(p));
      if (safePrivs.length === 0) throw new ClientToolError("INVALID_PRIVILEGE", runtimeT("sqlTools.errors.invalidPrivilege"));
      const header = safePrivs.includes("ALL") ? destructiveHeader("GRANT ALL PRIVILEGES", `${target} to ${principal}`) : "";
      const sql = `${header}GRANT ${safePrivs.join(", ")}\nON ${quoteQualified(target, dialect)}\nTO ${quoteIdent(principal, dialect)};`;
      return sqlText(sql, "grant.sql", { dialect, principal, privileges: safePrivs.join(", ") });
    },
    [
      dialectOpt(),
      { name: "principal", type: "text", default: "app_service", required: true },
      { name: "targetObject", type: "text", default: "orders", required: true },
      { name: "privileges", type: "text", default: "SELECT, INSERT, UPDATE", required: true },
    ],
  ),

  "sql-revoke-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const principal = opts.str("principal", "app_service") ?? "app_service";
      const target = opts.str("targetObject", "orders") ?? "orders";
      const privileges = splitList(opts.str("privileges", "DELETE, UPDATE"), ["DELETE"]).map((p) => p.toUpperCase());
      const sql = `REVOKE ${privileges.join(", ")}\nON ${quoteQualified(target, dialect)}\nFROM ${quoteIdent(principal, dialect)};`;
      return sqlText(sql, "revoke.sql", { dialect, principal });
    },
    [
      dialectOpt(),
      { name: "principal", type: "text", default: "app_service", required: true },
      { name: "targetObject", type: "text", default: "orders", required: true },
      { name: "privileges", type: "text", default: "DELETE, UPDATE", required: true },
    ],
  ),

  "sql-read-only-access-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const roleName = opts.str("roleName", "readonly_analytics") ?? "readonly_analytics";
      const schema = opts.str("schemaName", "public") ?? "public";
      const qR = quoteIdent(roleName, dialect);
      const qS = quoteIdent(schema, dialect);

      let sql: string;
      if (dialect === "postgresql") {
        sql = [
          `CREATE ROLE ${qR} NOLOGIN;`,
          `GRANT USAGE ON SCHEMA ${qS} TO ${qR};`,
          `GRANT SELECT ON ALL TABLES IN SCHEMA ${qS} TO ${qR};`,
          `ALTER DEFAULT PRIVILEGES IN SCHEMA ${qS} GRANT SELECT ON TABLES TO ${qR};`,
        ].join("\n");
      } else if (dialect === "mysql" || dialect === "mariadb") {
        sql = `CREATE ROLE IF NOT EXISTS ${qR};\nGRANT SELECT ON ${qS}.* TO ${qR};`;
      } else if (dialect === "sqlserver") {
        sql = `CREATE ROLE ${qR};\nGRANT SELECT ON SCHEMA::${qS} TO ${qR};`;
      } else {
        sql = `CREATE ROLE ${qR};\n-- Grant SELECT on each table in ${qS} to ${qR}.`;
      }
      return sqlText(sql, "readonly-access.sql", { dialect, roleName, schema });
    },
    [
      dialectOpt(),
      { name: "roleName", type: "text", default: "readonly_analytics", required: true },
      { name: "schemaName", type: "text", default: "public", required: true },
    ],
  ),

  "sql-row-level-security-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const table = opts.str("tableName", "orders") ?? "orders";
      const tenantColumn = opts.str("tenantColumn", "tenant_id") ?? "tenant_id";
      const roleName = opts.str("roleName", "app_service") ?? "app_service";
      const qT = quoteQualified(table, dialect);
      const qCol = quoteIdent(tenantColumn, dialect);
      const qR = quoteIdent(roleName, dialect);

      let sql: string;
      if (dialect === "postgresql") {
        sql = [
          `ALTER TABLE ${qT} ENABLE ROW LEVEL SECURITY;`,
          `ALTER TABLE ${qT} FORCE ROW LEVEL SECURITY;`,
          ``,
          `CREATE POLICY ${quoteIdent(`rls_${table}_tenant`, dialect)}`,
          `  ON ${qT}`,
          `  FOR ALL`,
          `  TO ${qR}`,
          `  USING (${qCol} = current_setting('app.current_tenant_id', true)::uuid)`,
          `  WITH CHECK (${qCol} = current_setting('app.current_tenant_id', true)::uuid);`,
        ].join("\n");
      } else if (dialect === "sqlserver") {
        sql = [
          `CREATE FUNCTION dbo.fn_tenant_predicate(@tenant_id UNIQUEIDENTIFIER)`,
          `RETURNS TABLE WITH SCHEMABINDING AS`,
          `RETURN SELECT 1 AS ok WHERE @tenant_id = CAST(SESSION_CONTEXT(N'tenant_id') AS UNIQUEIDENTIFIER);`,
          `GO`,
          `CREATE SECURITY POLICY ${quoteIdent(`rls_${table}_policy`, dialect)}`,
          `  ADD FILTER PREDICATE dbo.fn_tenant_predicate(${qCol}) ON ${qT},`,
          `  ADD BLOCK PREDICATE dbo.fn_tenant_predicate(${qCol}) ON ${qT}`,
          `  WITH (STATE = ON);`,
        ].join("\n");
      } else {
        sql = `-- ${DIALECT_SPECS[dialect].label} does not provide native PostgreSQL-style RLS; enforce tenant isolation via views + security definer procedures or application-layer predicates on ${qCol}.`;
      }
      return sqlText(sql, "row-level-security.sql", { dialect, table, native: DIALECT_SPECS[dialect].supportsRls });
    },
    [
      dialectOpt(),
      { name: "tableName", type: "text", default: "orders", required: true },
      { name: "tenantColumn", type: "text", default: "tenant_id", required: true },
      { name: "roleName", type: "text", default: "app_service" },
    ],
  ),

  "sql-audit-configuration-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const scope = opts.choice("auditScope", ["ddl_and_roles", "all_writes", "read_write_ddl"] as const, "ddl_and_roles");
      let sql: string;
      if (dialect === "postgresql") {
        const classes = scope === "ddl_and_roles" ? "ddl, role" : scope === "all_writes" ? "ddl, role, write" : "ddl, role, write, read";
        sql = `-- PostgreSQL pgaudit configuration (postgresql.conf / ALTER SYSTEM)\nALTER SYSTEM SET shared_preload_libraries = 'pgaudit';\nALTER SYSTEM SET pgaudit.log = '${classes}';\nALTER SYSTEM SET pgaudit.log_parameter = 'off'; -- avoid logging PII/secrets\nALTER SYSTEM SET log_connections = 'on';\nALTER SYSTEM SET log_disconnections = 'on';\n-- Restart PostgreSQL to load shared_preload_libraries.`;
      } else if (dialect === "mariadb") {
        sql = `-- MariaDB Audit Plugin (server_audit)\nINSTALL SONAME 'server_audit';\nSET GLOBAL server_audit_events = '${scope === "ddl_and_roles" ? "CONNECT,QUERY_DDL,QUERY_DCL" : "CONNECT,QUERY_DDL,QUERY_DCL,QUERY_DML"}';\nSET GLOBAL server_audit_logging = ON;`;
      } else if (dialect === "mysql") {
        // server_audit is a MariaDB-only plugin; MySQL uses audit_log (Enterprise Edition, also shipped by Percona Server).
        sql = `-- MySQL Enterprise Audit / Percona Server audit_log plugin (MySQL Community Edition ships no audit plugin)\nINSTALL PLUGIN audit_log SONAME 'audit_log.so';\nSET GLOBAL audit_log_connection_policy = 'ALL';\nSET GLOBAL audit_log_statement_policy = 'ALL';`;
      } else if (dialect === "sqlserver") {
        sql = `CREATE SERVER AUDIT SecurityAudit TO FILE (FILEPATH = '/var/opt/mssql/audit/', MAXSIZE = 100 MB);\nALTER SERVER AUDIT SecurityAudit WITH (STATE = ON);\nCREATE SERVER AUDIT SPECIFICATION SecurityAuditSpec FOR SERVER AUDIT SecurityAudit\n  ADD (FAILED_LOGIN_GROUP),\n  ADD (DATABASE_ROLE_MEMBER_CHANGE_GROUP),\n  ADD (SCHEMA_OBJECT_CHANGE_GROUP)\nWITH (STATE = ON);`;
      } else {
        sql = `-- Unified Auditing (Oracle)\nCREATE AUDIT POLICY security_baseline_pol ACTIONS CREATE USER, ALTER USER, DROP USER, GRANT, REVOKE;\nAUDIT POLICY security_baseline_pol;`;
      }
      return sqlText(sql, "audit-config.sql", { dialect, scope });
    },
    [
      dialectOpt(),
      {
        name: "auditScope",
        type: "select",
        default: "ddl_and_roles",
        options: [{ value: "ddl_and_roles" }, { value: "all_writes" }, { value: "read_write_ddl" }],
      },
    ],
  ),

  "sql-password-policy-generator": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      const minLength = opts.int("minLength", 14, 8, 64);
      const expireDays = opts.int("expireDays", 90, 0, 3650);
      let sql: string;
      if (dialect === "mysql" || dialect === "mariadb") {
        sql = [
          `INSTALL COMPONENT 'file://component_validate_password';`,
          `SET PERSIST validate_password.policy = 'STRONG';`,
          `SET PERSIST validate_password.length = ${minLength};`,
          `SET PERSIST validate_password.mixed_case_count = 1;`,
          `SET PERSIST validate_password.number_count = 1;`,
          `SET PERSIST validate_password.special_char_count = 1;`,
          `SET PERSIST default_password_lifetime = ${expireDays};`,
        ].join("\n");
      } else if (dialect === "oracle") {
        sql = `CREATE PROFILE app_security_profile LIMIT\n  PASSWORD_LIFE_TIME ${expireDays || "UNLIMITED"}\n  FAILED_LOGIN_ATTEMPTS 5\n  PASSWORD_LOCK_TIME 1/24\n  PASSWORD_REUSE_TIME 365\n  PASSWORD_VERIFY_FUNCTION ora12c_strong_verify_function;`;
      } else if (dialect === "postgresql") {
        sql = `-- PostgreSQL enforces SCRAM-SHA-256 hashing and supports passwordcheck / credcheck extensions.\nALTER SYSTEM SET password_encryption = 'scram-sha-256';\nSELECT pg_reload_conf();\n-- Enforce min length >= ${minLength} and rotation (${expireDays}d) via credcheck or external IdP/IAM auth.`;
      } else {
        sql = `-- Enforce CHECK_POLICY = ON, CHECK_EXPIRATION = ON on all logins (min length ${minLength}, rotation ${expireDays} days).`;
      }
      return sqlText(sql, "password-policy.sql", { dialect, minLength, expireDays });
    },
    [
      dialectOpt(),
      { name: "minLength", type: "number", default: 14, min: 8, max: 64 },
      { name: "expireDays", type: "number", default: 90, min: 0, max: 3650 },
    ],
  ),

  "sql-database-permission-analyzer": fromSqlText((source) => {
    const lines = source
      .split(/\r?\n/)
      .map((grant, idx) => ({ grant, line: idx + 1 }))
      .filter(({ grant }) => /\bGRANT\b/i.test(grant));
    const risks: { line: number; severity: "high" | "medium"; grant: string; reason: string }[] = [];
    lines.forEach(({ grant: sourceLine, line }) => {
      const grant = sourceLine.trim();
      if (/\bALL\s*(?:PRIVILEGES)?\b/i.test(grant))
        risks.push({ line, severity: "high", grant, reason: "Over-broad ALL PRIVILEGES grant." });
      if (/\bTO\s+PUBLIC\b/i.test(grant))
        risks.push({ line, severity: "high", grant, reason: "Grant to PUBLIC applies to every database user." });
      if (/\bWITH\s+GRANT\s+OPTION\b/i.test(grant))
        risks.push({ line, severity: "medium", grant, reason: "Allows grantee to re-delegate privileges." });
      if (/\bON\s+\*\.\*\b/i.test(grant))
        risks.push({ line, severity: "high", grant, reason: "Global *.* scope grants access across all schemas." });
    });
    return {
      grantStatementsAnalyzed: lines.length,
      riskCount: risks.length,
      passed: risks.length === 0,
      risks,
    };
  }),

  "sql-database-security-checklist": fromSqlForm(
    (opts) => {
      const dialect = getDialect(opts);
      return {
        dialect: DIALECT_SPECS[dialect].label,
        categories: [
          {
            area: "Authentication & Transport",
            items: [
              dialect === "postgresql"
                ? "Use scram-sha-256 in pg_hba.conf; disable trust and md5."
                : "Disable anonymous accounts and weak legacy auth plugins.",
              "Require TLS 1.2+ with verify-full / certificate pinning for client and replication connections.",
              "Rotate credentials regularly and store secrets in a vault, never in source control.",
            ],
          },
          {
            area: "Authorization & Least Privilege",
            items: [
              "Separate migration/DDL owner role from runtime application role (no DDL or DROP rights for app role).",
              "Revoke default CREATE privileges on public schema and avoid GRANT ALL or TO PUBLIC.",
              "Enable Row-Level Security (RLS) or tenant-scoped views for multi-tenant tables.",
            ],
          },
          {
            area: "Query & Data Safety",
            items: [
              "Use parameterized queries / prepared statements exclusively across all application layers.",
              "Mask or anonymize PII before copying backups to staging or development environments.",
              "Enable DDL/DCL/failed-login auditing without logging plaintext query secrets.",
            ],
          },
          {
            area: "Operations & Backup Security",
            items: [
              "Encrypt backups at rest and verify restore drills quarterly.",
              "Restrict database port exposure to private subnets/VPCs with host-based firewall rules.",
              "Apply engine security patch releases on a regular schedule.",
            ],
          },
        ],
      };
    },
    [dialectOpt()],
  ),
};
