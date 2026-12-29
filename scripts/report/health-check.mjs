#!/usr/bin/env node
// Post-rebuild health check, localhost only and read-only: container health, frontend and backend HTTP, Flyway version.
//   node scripts/report/health-check.mjs [--wait <seconds>]     exit 0 = every check passed
// It reads no .env file and prints no response bodies, environment values or command error output.
import { execFile } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

export const MIN_FLYWAY = 93;
export const CONTAINERS = [
  'shadow-services-postgres-1',
  'shadow-services-redis-1',
  'shadow-services-resource-storage-1',
  'tool_all-backend-1',
  'tool_all-frontend-1',
];
const POSTGRES = CONTAINERS[0];
const FLYWAY_SQL =
  'select coalesce(max(version::int) filter (where success), 0), count(*) filter (where not success) ' +
  "from flyway_schema_history where version ~ '^[0-9]+$'";

const run = promisify(execFile);
const docker = async (args) => (await run('docker', args, { timeout: 20_000 })).stdout.trim();

function port(value, fallback) {
  const n = Number(value ?? fallback);
  if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error('invalid port override');
  return n;
}

export function endpoints(env = process.env) {
  const backend = `http://127.0.0.1:${port(env.BACKEND_PORT, 8081)}`;
  return [
    { name: 'backend /actuator/health', url: `${backend}/actuator/health`, up: true },
    { name: 'frontend /', url: `http://127.0.0.1:${port(env.FRONTEND_PORT, 3000)}/` },
  ];
}

async function checkContainer(name, exec) {
  try {
    const state = await exec([
      'inspect', '--format', '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}', name,
    ]);
    return { name: `container ${name}`, ok: state === 'running healthy', detail: state };
  } catch {
    return { name: `container ${name}`, ok: false, detail: 'not found or docker unavailable' };
  }
}

async function checkHttp({ name, url, up }, request) {
  try {
    const res = await request(url, { redirect: 'follow', signal: AbortSignal.timeout(20_000) });
    let ok = res.status === 200;
    if (ok && up) ok = (await res.json()).status === 'UP';
    return { name, ok, detail: `HTTP ${res.status}${up && res.status === 200 && !ok ? ', status not UP' : ''}` };
  } catch {
    return { name, ok: false, detail: 'no valid response' };
  }
}

async function checkFlyway(exec) {
  const name = `flyway version >= ${MIN_FLYWAY}`;
  try {
    // psql runs inside the postgres container over its local socket, so no password is passed or printed.
    const out = await exec([
      'exec', POSTGRES, 'sh', '-c', 'exec psql -U "$POSTGRES_USER" -d shadowtools -Atc "$1"', 'sh', FLYWAY_SQL,
    ]);
    const match = /^(\d+)\|(\d+)$/.exec(out);
    if (!match) return { name, ok: false, detail: 'unexpected query result' };
    const [version, failed] = [Number(match[1]), Number(match[2])];
    return { name, ok: version >= MIN_FLYWAY && failed === 0, detail: `version ${version}, failed migrations ${failed}` };
  } catch {
    return { name, ok: false, detail: 'query failed' };
  }
}

export async function healthCheck({ exec = docker, request = fetch, env = process.env } = {}) {
  return Promise.all([
    ...CONTAINERS.map((name) => checkContainer(name, exec)),
    ...endpoints(env).map((endpoint) => checkHttp(endpoint, request)),
    checkFlyway(exec),
  ]);
}

async function main(argv) {
  const at = argv.indexOf('--wait');
  const seconds = at < 0 ? 0 : Number(argv[at + 1]);
  if (!Number.isFinite(seconds) || seconds < 0) throw new Error('usage: health-check.mjs [--wait <seconds>]');
  const deadline = Date.now() + seconds * 1000;
  let results = await healthCheck();
  while (results.some((r) => !r.ok) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    results = await healthCheck();
  }
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}: ${r.detail}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? `${failed} of ${results.length} checks failed` : `all ${results.length} checks passed`);
  process.exitCode = failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 2;
  });
}
