// Minimal Chrome DevTools Protocol client. No dependencies: Node's built-in fetch and WebSocket only.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CANDIDATES = [
  process.env.CHROME_BIN,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
];

export async function launchChrome() {
  const bin = CANDIDATES.find((c) => c && existsSync(c));
  if (!bin) throw new Error("Chrome not found. Set CHROME_BIN to a Chrome or Chromium executable.");
  const dir = mkdtempSync(join(tmpdir(), "lm-sync-chrome-"));
  const proc = spawn(
    bin,
    ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run",
      "--no-default-browser-check", "--hide-scrollbars", "--force-device-scale-factor=1", "about:blank"],
    { stdio: "ignore" },
  );
  let port = 0;
  for (let i = 0; i < 100 && !port; i++) {
    await new Promise((r) => setTimeout(r, 100));
    try { port = Number(readFileSync(join(dir, "DevToolsActivePort"), "utf8").split("\n")[0]); } catch { /* not yet */ }
  }
  const close = () => { try { proc.kill(); } catch { /* already gone */ } try { rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ } };
  if (!port) { close(); throw new Error("Chrome did not start a debugging port."); }
  return { port, close };
}

export async function connect(port) {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = targets.find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("DevTools connection failed")); });
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(`${msg.error.message}`)) : res(msg.result);
    } else if (msg.method) (listeners.get(msg.method) || []).forEach((fn) => fn(msg.params));
  };
  return {
    send: (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); }),
    once: (method) => new Promise((res) => { const fn = (p) => { listeners.set(method, (listeners.get(method) || []).filter((f) => f !== fn)); res(p); }; listeners.set(method, [...(listeners.get(method) || []), fn]); }),
    close: () => ws.close(),
  };
}
