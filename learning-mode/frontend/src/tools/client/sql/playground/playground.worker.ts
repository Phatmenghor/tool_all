/* Web Worker entry for the SQL playgrounds: one job per worker. The page terminates it when done, on timeout or on cancel. */
import { executeJob, type PlaygroundJob, type WorkerReply } from "./engine";

const reply = (message: WorkerReply) => self.postMessage(message);

self.onmessage = async (event: MessageEvent<PlaygroundJob>) => {
  try {
    const data = await executeJob(event.data, () => reply({ type: "started" }));
    reply({ type: "done", data });
  } catch (err) {
    reply({ type: "error", message: err instanceof Error ? err.message : String(err) });
  }
};
