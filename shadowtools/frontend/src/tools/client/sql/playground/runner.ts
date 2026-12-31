/* Runs a playground job off the main thread and stops it: the worker is terminated on timeout, cancel, failure and success.
 * Where no Worker exists (Node tests) the job runs in-process, with no time limit. */
import { runtimeT } from "@/i18n/runtime";
import { ClientToolError } from "../../shared/report";
import { executeJob, type JobData, type PlaygroundJob, type WorkerReply } from "./engine";

/** Longest the user's statements may run. */
export const QUERY_TIMEOUT_MS = 10_000;
/** Longest the engine may take to download, start and load the sample data. */
export const LOAD_TIMEOUT_MS = 60_000;

const STOP_CODES = new Set(["PLAYGROUND_TIMEOUT", "PLAYGROUND_CANCELLED", "PLAYGROUND_WORKER_FAILED"]);

/** True when the run was stopped or the worker broke, as opposed to the SQL itself failing. */
export const isPlaygroundStop = (err: unknown): boolean => err instanceof ClientToolError && STOP_CODES.has(err.code);

const cancelled = () => new ClientToolError("PLAYGROUND_CANCELLED", runtimeT("sqlTools.errors.playgroundCancelled"));

export async function runPlaygroundJob<J extends PlaygroundJob>(job: J, signal?: AbortSignal): Promise<JobData<J>> {
  if (signal?.aborted) throw cancelled();
  if (typeof Worker === "undefined") return (await executeJob(job)) as JobData<J>;

  const worker = new Worker(new URL("./playground.worker.ts", import.meta.url), { type: "module" });
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  try {
    return await new Promise<JobData<J>>((resolve, reject) => {
      const limit = (ms: number, key: "playgroundTimeout" | "playgroundLoadTimeout") => {
        clearTimeout(timer);
        timer = setTimeout(
          () => reject(new ClientToolError("PLAYGROUND_TIMEOUT", runtimeT(`sqlTools.errors.${key}`, { seconds: ms / 1000 }))),
          ms,
        );
      };
      const broken = (detail: string) =>
        reject(new ClientToolError("PLAYGROUND_WORKER_FAILED", runtimeT("sqlTools.errors.playgroundWorkerFailed", { detail })));

      onAbort = () => reject(cancelled());
      signal?.addEventListener("abort", onAbort);
      worker.onmessage = (event: MessageEvent<WorkerReply>) => {
        const message = event.data;
        if (message.type === "started") limit(QUERY_TIMEOUT_MS, "playgroundTimeout");
        else if (message.type === "done") resolve(message.data as JobData<J>);
        else reject(new Error(message.message));
      };
      worker.onerror = (event) => broken(event.message || "worker error");
      worker.onmessageerror = () => broken("unreadable reply");
      limit(LOAD_TIMEOUT_MS, "playgroundLoadTimeout");
      worker.postMessage(job);
    });
  } finally {
    clearTimeout(timer);
    if (onAbort) signal?.removeEventListener("abort", onAbort);
    worker.terminate();
  }
}
