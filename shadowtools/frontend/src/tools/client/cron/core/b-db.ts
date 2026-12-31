/* Shared helpers of the Database Scheduled Job generators: identifiers, limit text, option sets and the shell header that reads credentials from a protected file. */
import { line, lim, tx, nu, bo, se, destructiveWarning, type Opts, type Pair } from "./b-kit";
import { fail } from "./errors";

export const dbLim = (platform: string, kh: string, extra = ""): Pair =>
  lim(
    `${platform} ${extra} Generated text only: nothing connects to a database. Test on a copy of the data first; scheduled statements run unattended, a destructive one cannot be undone without a backup. Credentials are never written into the output: scripts read them from a protected file or the environment.`,
    `${kh} ${extra} បង្កើតតែអត្ថបទ គ្មានអ្វីភ្ជាប់ទៅមូលដ្ឋានទិន្នន័យទេ។ សាកល្បងលើច្បាប់ចម្លងទិន្នន័យជាមុន សេចក្តីប្រកាសតាមកាលវិភាគរត់ដោយគ្មានអ្នកមើល ការលុបមិនអាចត្រឡប់វិញបានទេបើគ្មានការបម្រុងទុក។ ព័ត៌មានសម្ងាត់មិនត្រូវបានសរសេរក្នុងលទ្ធផលទេ៖ ស្គ្រីបអានវាពីឯកសារការពារ ឬបរិស្ថាន។`,
  );

export function sqlId(o: Opts, key: string, def: string): string {
  const v = line(o, key, def, true);
  if (!/^[A-Za-z_][A-Za-z0-9_$]{0,62}$/.test(v)) fail("bBadName", { name: key });
  return v;
}
/** schema.table or table (identifier characters only). */
export function sqlTable(o: Opts, key: string, def: string): string {
  const v = line(o, key, def, true);
  if (!/^[A-Za-z_][A-Za-z0-9_$]{0,62}(\.[A-Za-z_][A-Za-z0-9_$]{0,62})?$/.test(v)) fail("bBadName", { name: key });
  return v;
}
export const qPg = (id: string): string =>
  id
    .split(".")
    .map((p) => `"${p}"`)
    .join(".");
export const qMy = (id: string): string =>
  id
    .split(".")
    .map((p) => `\`${p}\``)
    .join(".");
/** A SQL string literal ('' doubling); rejects NUL and newlines through line(). */
export const sqlStr = (s: string): string => `'${s.replace(/'/g, "''")}'`;

/** Free SQL statement text: one statement, no NUL; a trailing semicolon is removed. */
export function sqlStatement(o: Opts, key: string, def: string): string {
  const v = line(o, key, def, true).replace(/;+\s*$/, "");
  if (v.includes(";")) fail("bSingleLine", { name: `${key} (one statement, no semicolons inside)` });
  return v;
}

export const DB = {
  engine: se("engine", ["postgresql", "mysql"], "postgresql", "Database engine.", "ម៉ាស៊ីនមូលដ្ឋានទិន្នន័យ។"),
  database: tx("database", "appdb", "Database name.", "ឈ្មោះមូលដ្ឋានទិន្នន័យ។"),
  user: tx(
    "dbUser",
    "backup",
    "Database user (a low-privilege account made for this job).",
    "អ្នកប្រើមូលដ្ឋានទិន្នន័យ (គណនីសិទ្ធិទាបបង្កើតសម្រាប់ការងារនេះ)។",
  ),
  host: tx("dbHost", "localhost", "Database host.", "ម៉ាស៊ីនមូលដ្ឋានទិន្នន័យ។"),
  table: tx("table", "public.events", "Table (schema.table).", "តារាង (schema.table)។"),
  column: tx("column", "created_at", "Timestamp column.", "ជួរស្តិតពេលវេលា។"),
  days: nu("days", 90, 1, 36500, "Age in days.", "អាយុជាថ្ងៃ។"),
  batch: nu("batch", 5000, 100, 1_000_000, "Rows per batch.", "ចំនួនជួរក្នុងមួយ batch។"),
  dir: tx("dir", "/var/backups/db", "Absolute directory on the server for output files.", "ថតផ្លូវពេញលើម៉ាស៊ីនបម្រើសម្រាប់ឯកសារលទ្ធផល។"),
  confirm: bo(
    "confirm",
    false,
    "I understand this changes or removes data: write the real statement. Off = the statement is commented out and only the dry-run count is active.",
    "ខ្ញុំយល់ថាវាផ្លាស់ប្តូរ ឬលុបទិន្នន័យ៖ សរសេរសេចក្តីប្រកាសពិត។ បិទ = សេចក្តីប្រកាសត្រូវបានដាក់មតិយោបល់ ហើយមានតែការរាប់សាកល្បងសកម្ម។",
  ),
};

export function hostOf(o: Opts): string {
  const h = line(o, "dbHost", "localhost");
  if (!/^[A-Za-z0-9._-]{1,253}$/.test(h)) fail("bBadAddress", { value: h.slice(0, 40) });
  return h;
}
export function userOf(o: Opts): string {
  const u = line(o, "dbUser", "backup");
  if (!/^[A-Za-z0-9_.@-]{1,63}$/.test(u)) fail("bBadName", { name: "dbUser" });
  return u;
}
export function dirOf(o: Opts, def = "/var/backups/db"): string {
  const d = line(o, "dir", def);
  if (!/^\/[A-Za-z0-9._/-]{1,200}$/.test(d) || d.includes("..") || d === "/") fail("bBadDir", { value: d.slice(0, 40) });
  return d.replace(/\/+$/, "");
}

/** Shell header: strict mode, fixed PATH, lock, credentials from a mode-600 file, never inline. */
export function dbScriptHead(name: string, desc: string, engine: "postgresql" | "mysql", o: Opts): string {
  const host = hostOf(o);
  const user = userOf(o);
  const dbn = sqlId(o, "database", "appdb");
  const cred =
    engine === "postgresql"
      ? `# Credentials: ~/.pgpass (chmod 600) with the line  ${host}:5432:${dbn}:${user}:<password>  -- never put the password in this script.\nexport PGHOST=${host} PGUSER=${user} PGDATABASE=${dbn}\n`
      : `# Credentials: ~/.my.cnf-job (chmod 600) with [client] user=${user} and password=... -- never put the password in this script.\nMYSQL_DEFAULTS=\${MYSQL_DEFAULTS:-$HOME/.my.cnf-job}\n[ -r "$MYSQL_DEFAULTS" ] || { echo "missing $MYSQL_DEFAULTS" >&2; exit 2; }\nDB=${dbn}\nHOST=${host}\n`;
  return `#!/usr/bin/env bash
# ${desc}
set -euo pipefail
umask 077
export PATH=/usr/local/bin:/usr/bin:/bin
exec 9> "/var/lock/${name}.lock"
flock -n 9 || { echo "$(date -Is) ${name}: previous run still active, skipping" >&2; exit 0; }
log() { printf '%s %s\\n' "$(date -Is)" "$*"; }
${cred}`;
}

export { destructiveWarning };
