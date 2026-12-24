/* Time limit and cancel for the SQL playgrounds. jsdom has no Worker, so one is stubbed: a scripted fake for the protocol,
 * and a Node worker thread running real sql.js to show that terminating stops a query that never ends. */
import { createRequire } from "node:module";
import { Worker as NodeThread } from "node:worker_threads";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SQL_TOOLS } from "..";
import type { PlaygroundJob, WorkerReply } from "../playground/engine";
import { LOAD_TIMEOUT_MS, QUERY_TIMEOUT_MS, runPlaygroundJob } from "../playground/runner";

const job: PlaygroundJob = { kind: "query", engine: "sqlite", seed: "", statements: ["SELECT 1"], maxRows: 10 };

class FakeWorker {
  static last: FakeWorker;
  onmessage: ((event: { data: WorkerReply }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  sent: PlaygroundJob | null = null;
  terminated = false;
  constructor() {
    FakeWorker.last = this;
  }
  postMessage(value: PlaygroundJob) {
    this.sent = value;
  }
  terminate() {
    this.terminated = true;
  }
  say(data: WorkerReply) {
    this.onmessage?.({ data });
  }
}

/** Resolves with the rejection, so that it is handled before the fake clock moves. */
const failure = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error("expected a failure");
    },
    (err: { code?: string; message: string }) => err,
  );

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("SQL playground runner", () => {
  const fake = () => {
    vi.useFakeTimers();
    vi.stubGlobal("Worker", FakeWorker);
  };

  it("returns the worker's data and terminates the worker", async () => {
    fake();
    const run = runPlaygroundJob(job);
    FakeWorker.last.say({ type: "started" });
    FakeWorker.last.say({ type: "done", data: { columns: ["a"], rows: [{ a: 1 }], truncated: false } });
    await expect(run).resolves.toEqual({ columns: ["a"], rows: [{ a: 1 }], truncated: false });
    expect(FakeWorker.last.sent).toEqual(job);
    expect(FakeWorker.last.terminated).toBe(true);
  });

  it("stops a query that runs past the limit, counted from when the query starts", async () => {
    fake();
    const run = failure(runPlaygroundJob(job));
    await vi.advanceTimersByTimeAsync(QUERY_TIMEOUT_MS + 1); // still loading: the query limit does not apply yet
    expect(FakeWorker.last.terminated).toBe(false);
    FakeWorker.last.say({ type: "started" });
    await vi.advanceTimersByTimeAsync(QUERY_TIMEOUT_MS - 1);
    expect(FakeWorker.last.terminated).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect((await run).code).toBe("PLAYGROUND_TIMEOUT");
    expect(FakeWorker.last.terminated).toBe(true);
  });

  it("stops an engine that never finishes loading", async () => {
    fake();
    const run = failure(runPlaygroundJob(job));
    await vi.advanceTimersByTimeAsync(LOAD_TIMEOUT_MS);
    expect((await run).code).toBe("PLAYGROUND_TIMEOUT");
    expect(FakeWorker.last.terminated).toBe(true);
  });

  it("terminates the worker on cancel, and starts none when already cancelled", async () => {
    fake();
    const aborter = new AbortController();
    const run = failure(runPlaygroundJob(job, aborter.signal));
    const worker = FakeWorker.last;
    aborter.abort();
    expect((await run).code).toBe("PLAYGROUND_CANCELLED");
    expect(worker.terminated).toBe(true);
    expect((await failure(runPlaygroundJob(job, aborter.signal))).code).toBe("PLAYGROUND_CANCELLED");
    expect(FakeWorker.last).toBe(worker);
  });

  it("reports a crashed worker", async () => {
    fake();
    const run = failure(runPlaygroundJob(job));
    FakeWorker.last.onerror?.({ message: "out of memory" });
    expect((await run).code).toBe("PLAYGROUND_WORKER_FAILED");
    expect(FakeWorker.last.terminated).toBe(true);
  });

  it("keeps each tool's error code for SQL errors and does not call a timed-out script invalid", async () => {
    fake();
    const start = (slug: string, text: string) => failure(Promise.resolve(SQL_TOOLS[slug].run({ text, options: {} })));

    const failed = start("sqlite-playground", "SELECT nope");
    FakeWorker.last.say({ type: "error", message: "no such column: nope" });
    expect(await failed).toMatchObject({ code: "SQLITE_EXEC_ERROR", message: "no such column: nope" });

    for (const slug of ["sqlite-playground", "sql-transaction-simulator", "sql-migration-validator"]) {
      const run = start(slug, "SELECT 1");
      FakeWorker.last.say({ type: "started" });
      await vi.advanceTimersByTimeAsync(QUERY_TIMEOUT_MS);
      expect((await run).code, slug).toBe("PLAYGROUND_TIMEOUT");
    }
  });

  it("really stops an endless recursive query running in another thread", async () => {
    const sqlJs = createRequire(import.meta.url).resolve("sql.js");
    let exited: Promise<unknown> | undefined;
    let report: () => void = () => {};
    const running = new Promise<void>((resolve) => (report = resolve));
    class ThreadWorker extends FakeWorker {
      private thread = new NodeThread(
        `const { parentPort, workerData } = require("node:worker_threads");
         parentPort.once("message", async (job) => {
           const SQL = await require(workerData)();
           const db = new SQL.Database();
           parentPort.postMessage({ type: "started" });
           for (const statement of job.statements) db.exec(statement);
           parentPort.postMessage({ type: "done", data: null });
         });`,
        { eval: true, workerData: sqlJs },
      );
      constructor() {
        super();
        this.thread.on("message", (data: WorkerReply) => {
          this.say(data);
          if (data.type === "started") report();
        });
      }
      override postMessage(value: PlaygroundJob) {
        this.thread.postMessage(value);
      }
      override terminate() {
        exited = this.thread.terminate();
      }
    }
    vi.stubGlobal("Worker", ThreadWorker);

    const aborter = new AbortController();
    const endless = "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n) SELECT COUNT(*) FROM n;";
    const run = failure(runPlaygroundJob({ ...job, statements: [endless] }, aborter.signal));
    await running;
    await new Promise((resolve) => setTimeout(resolve, 300));
    aborter.abort();
    expect((await run).code).toBe("PLAYGROUND_CANCELLED");
    await exited; // hangs, and so times out, if the thread cannot be interrupted
  });
});
