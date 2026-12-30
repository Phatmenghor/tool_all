/* Machine readings (macOS, Linux, Windows). Every field is null when it cannot be read; nothing is guessed. */
import { execFileSync } from "node:child_process";
import { cpus, freemem, hostname, loadavg, platform, totalmem } from "node:os";
import { statfsSync } from "node:fs";

const run = (cmd, args) => {
  try {
    return execFileSync(cmd, args, { encoding: "utf8", timeout: 4000, stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return "";
  }
};

export function readResources() {
  const cores = cpus().length;
  const load1 = loadavg()[0];
  const r = {
    platform: platform(), host: hostname(), cores, load1: platform() === "win32" ? null : load1, loadPerCore: platform() === "win32" ? null : load1 / cores,
    memTotalGb: +(totalmem() / 2 ** 30).toFixed(1), memFreeGb: null, swapUsedPercent: null, swapUsedGb: null, memoryPressure: null, diskFreeGb: null,
    heavyProcesses: null,
  };
  try {
    const s = statfsSync(process.cwd());
    r.diskFreeGb = +((s.bavail * s.bsize) / 2 ** 30).toFixed(1);
  } catch { /* leave null */ }
  if (platform() === "darwin") {
    const swap = run("sysctl", ["-n", "vm.swapusage"]); // total = 8192.00M  used = 6000.00M  free = ...
    const m = swap.match(/total = ([\d.]+)M\s+used = ([\d.]+)M/);
    if (m && +m[1] > 0) (r.swapUsedPercent = Math.round((+m[2] / +m[1]) * 100)), (r.swapUsedGb = +(+m[2] / 1024).toFixed(1));
    else if (m) r.swapUsedPercent = 0;
    const mp = run("sysctl", ["-n", "kern.memorystatus_vm_pressure_level"]).trim(); // 1 normal, 2 warn, 4 critical
    r.memoryPressure = { 1: "normal", 2: "warn", 4: "critical" }[mp] ?? null;
    const vm = run("vm_stat", []);
    const page = +(vm.match(/page size of (\d+)/)?.[1] ?? 16384);
    const pages = (k) => +(vm.match(new RegExp(k + ":\\s+(\\d+)"))?.[1] ?? 0);
    r.memFreeGb = +(((pages("Pages free") + pages("Pages inactive") + pages("Pages speculative")) * page) / 2 ** 30).toFixed(1);
  } else if (platform() === "linux") {
    const mi = run("cat", ["/proc/meminfo"]);
    const kb = (k) => +(mi.match(new RegExp(k + ":\\s+(\\d+)"))?.[1] ?? NaN);
    if (!Number.isNaN(kb("MemAvailable"))) r.memFreeGb = +(kb("MemAvailable") / 2 ** 20).toFixed(1);
    const st = kb("SwapTotal");
    if (st > 0) (r.swapUsedPercent = Math.round(((st - kb("SwapFree")) / st) * 100)), (r.swapUsedGb = +((st - kb("SwapFree")) / 2 ** 20).toFixed(1));
    else if (st === 0) r.swapUsedPercent = 0;
    const psi = run("cat", ["/proc/pressure/memory"]).match(/some avg10=([\d.]+)/)?.[1];
    if (psi !== undefined) r.memoryPressure = +psi > 40 ? "critical" : +psi > 10 ? "warn" : "normal";
  } else {
    r.memFreeGb = +(freemem() / 2 ** 30).toFixed(1);
  }
  return r;
}

/** Next worker-count target from readings: reduce on pressure, raise only with headroom and waiting work. */
export function nextConcurrency({ current, res, cfg, queued }) {
  const c = cfg.concurrency;
  const why = [];
  const rd = c.reduceWhen;
  if (res.swapUsedPercent !== null && res.swapUsedPercent >= rd.swapUsedPercent) why.push(`swap ${res.swapUsedPercent}%`);
  if (res.loadPerCore !== null && res.loadPerCore >= rd.loadPerCore) why.push(`load ${res.load1.toFixed(1)} on ${res.cores} cores`);
  if (res.memoryPressure && rd.memoryPressure.includes(res.memoryPressure)) why.push(`memory pressure ${res.memoryPressure}`);
  if (res.diskFreeGb !== null && res.diskFreeGb < rd.diskFreeGb) why.push(`disk ${res.diskFreeGb} GB free`);
  if (why.length) return { target: Math.max(c.min, current - 1), action: current > c.min ? "reduce" : "hold", why: why.join(", ") };
  const rs = c.raiseWhen;
  const calm = (res.swapUsedPercent ?? 0) < rs.swapUsedPercent && (res.loadPerCore ?? 0) < rs.loadPerCore && res.memoryPressure !== "warn" && res.memoryPressure !== "critical";
  if (calm && queued > current && current < c.max) return { target: current + 1, action: "raise", why: "headroom and waiting work" };
  return { target: current, action: "hold", why: "" };
}
