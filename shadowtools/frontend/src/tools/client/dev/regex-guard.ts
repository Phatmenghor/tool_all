/* Runs a regex scan off the main thread so a catastrophic pattern cannot freeze the page. */

export interface ScanHit {
  index: number;
  text: string;
  groups: (string | null)[];
  named: [string, string | null][] | null;
}
export interface ScanResult {
  hits: ScanHit[];
  total: number;
  capped: boolean;
}
export class RegexTimeout extends Error {}

/** The scan loop. It is shipped to the worker as text, so it must not use anything outside itself. */
function scan(source: string, flags: string, subject: string, all: boolean, keep: number, cap: number): ScanResult {
  const re = new RegExp(source, flags);
  re.lastIndex = 0;
  const hits: ScanHit[] = [];
  let total = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(subject))) {
    total += 1;
    if (hits.length < keep) {
      hits.push({
        index: m.index,
        text: m[0],
        groups: m.slice(1).map((g) => (g === undefined ? null : g)),
        named: m.groups ? Object.entries(m.groups).map(([k, v]) => [k, v === undefined ? null : v] as [string, string | null]) : null,
      });
    }
    if (!all) break;
    if (total >= cap) return { hits, total, capped: true };
    if (m[0] === "") re.lastIndex += 1;
  }
  return { hits, total, capped: false };
}

/** Scans in a Web Worker and stops it after `timeoutMs`; without Worker support (tests, old browsers) it scans inline. */
export function scanRegex(re: RegExp, subject: string, all: boolean, keep: number, cap: number, timeoutMs = 2000): Promise<ScanResult> {
  if (typeof Worker === "undefined" || typeof Blob === "undefined" || typeof URL === "undefined" || !URL.createObjectURL) {
    return Promise.resolve(scan(re.source, re.flags, subject, all, keep, cap));
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(
      new Blob(
        [`const scan=${scan.toString()};self.onmessage=(e)=>{const a=e.data;self.postMessage(scan(a[0],a[1],a[2],a[3],a[4],a[5]));};`],
        {
          type: "text/javascript",
        },
      ),
    );
    const worker = new Worker(url);
    const done = () => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
    };
    const timer = setTimeout(() => {
      done();
      reject(new RegexTimeout());
    }, timeoutMs);
    worker.onmessage = (e: MessageEvent<ScanResult>) => {
      done();
      resolve(e.data);
    };
    worker.onerror = (e) => {
      done();
      reject(new Error(e.message || "regex worker failed"));
    };
    worker.postMessage([re.source, re.flags, subject, all, keep, cap]);
  });
}
