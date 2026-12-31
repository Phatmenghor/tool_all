/* The SQL playground engines themselves (sql.js and PGlite). No UI or i18n imports: this module runs inside the
 * playground Web Worker, and in-process where no Worker exists (Node tests). Errors are thrown as the engine reports them. */

export type SqlJsModule = Awaited<ReturnType<typeof import("sql.js").default>>;

export type QueryJob = {
  kind: "query";
  engine: "sqlite" | "postgresql";
  seed: string;
  statements: string[];
  maxRows: number;
};

export type TransactionJob = {
  kind: "transaction";
  seed: string;
  statements: string[];
  finalAction: "COMMIT" | "ROLLBACK";
};

export type PlaygroundJob = QueryJob | TransactionJob;

export type QueryData = { columns: string[]; rows: Record<string, unknown>[]; truncated: boolean };
export type TransactionData = Record<"before" | "inside" | "after", Record<string, unknown>[]>;
export type JobData<J extends PlaygroundJob> = J extends QueryJob ? QueryData : TransactionData;

/** Messages the worker sends back: `started` once the database is loaded and seeded, then `done` or `error`. */
export type WorkerReply = { type: "started" } | { type: "done"; data: unknown } | { type: "error"; message: string };

let sqlJsPromise: Promise<SqlJsModule> | null = null;

function getSqlJs(): Promise<SqlJsModule> {
  if (!sqlJsPromise) {
    sqlJsPromise = (async () => {
      const initSqlJs = (await import("sql.js")).default;
      const isNode = typeof process !== "undefined" && Boolean(process.versions?.node);
      // An absolute URL, because a bundled worker script is not necessarily served from the site root.
      return initSqlJs(isNode ? undefined : { locateFile: (file: string) => new URL(`/wasm/${file}`, self.location.origin).href });
    })();
  }
  return sqlJsPromise;
}

async function runSqliteQuery(job: QueryJob, onStarted: () => void): Promise<QueryData> {
  const SQL = await getSqlJs();
  const db = new SQL.Database();
  try {
    if (job.seed.trim()) db.run(job.seed);
    onStarted();
    const out: QueryData = { columns: [], rows: [], truncated: false };
    for (const statement of job.statements) {
      for (const query of db.iterateStatements(statement)) {
        let hasRow = query.step();
        const columns = query.getColumnNames();
        if (columns.length === 0) continue;
        out.columns = columns;
        out.rows = [];
        out.truncated = false;
        while (hasRow) {
          if (out.rows.length < job.maxRows) {
            const values = query.get();
            out.rows.push(Object.fromEntries(columns.map((column, index) => [column, values[index] ?? null])));
          } else {
            out.truncated = true;
          }
          hasRow = query.step();
        }
      }
    }
    return out;
  } finally {
    db.close();
  }
}

async function runPostgresQuery(job: QueryJob, onStarted: () => void): Promise<QueryData> {
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = new PGlite();
  try {
    await pg.waitReady;
    if (job.seed.trim()) await pg.exec(job.seed);
    onStarted();
    const out: QueryData = { columns: [], rows: [], truncated: false };
    for (const statement of job.statements) {
      const res = await pg.query(statement);
      if (res.fields.length > 0) {
        out.columns = res.fields.map((f) => f.name);
        out.truncated = res.rows.length > job.maxRows;
        out.rows = (res.rows as Record<string, unknown>[]).slice(0, job.maxRows);
      }
    }
    return out;
  } finally {
    await pg.close();
  }
}

/** Runs the statements inside one transaction and reads the customers table before, inside and after it. */
async function runTransaction(job: TransactionJob, onStarted: () => void): Promise<TransactionData> {
  const SQL = await getSqlJs();
  const db = new SQL.Database();
  try {
    db.run(job.seed);
    onStarted();
    const snapshot = () => {
      const r = db.exec("SELECT id, full_name, tier FROM customers ORDER BY id")[0];
      return r ? r.values.map((v) => Object.fromEntries(r.columns.map((c, i) => [c, v[i]]))) : [];
    };
    const before = snapshot();
    db.run("BEGIN TRANSACTION;");
    for (const statement of job.statements) db.run(statement);
    const inside = snapshot();
    db.run(`${job.finalAction};`);
    return { before, inside, after: snapshot() };
  } finally {
    db.close();
  }
}

/** Runs one job in a fresh in-memory database. `onStarted` fires when loading is over and the user's SQL begins. */
export function executeJob(job: PlaygroundJob, onStarted: () => void = () => {}): Promise<QueryData | TransactionData> {
  if (job.kind === "transaction") return runTransaction(job, onStarted);
  return job.engine === "sqlite" ? runSqliteQuery(job, onStarted) : runPostgresQuery(job, onStarted);
}
