#!/usr/bin/env node
// Smoke test of /api/v1/admin/tool-testing against the LOCAL app.
//   node scripts/report/smoke-test-management.mjs [--base-url http://localhost:8081]
// Credentials: APP_ADMIN_EMAIL / APP_ADMIN_PASSWORD from the environment, .env, then .env.example.
// It never records a manual result: every manual write and bulk action sent here must be rejected or
// match no tool, and the script checks that the tool is unchanged afterwards. The one real write is the
// evidence import, which only touches automated evidence and is idempotent.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const API = '/api/v1/admin/tool-testing';
const NO_SUCH_ID = '00000000-0000-0000-0000-000000000000';

export function localBaseUrl(value) {
  const url = new URL(value);
  const host = url.hostname;
  const local = host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.localhost');
  if (!local || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error(`Refusing to run against a non-local address: ${url.host}`);
  }
  return url.origin;
}

export function settings(root = ROOT, env = process.env) {
  const merged = {};
  for (const name of ['.env.example', '.env']) {
    const file = join(root, name);
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const match = /^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (match && match[2]) merged[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2');
    }
  }
  return { ...merged, ...Object.fromEntries(Object.entries(env).filter(([, v]) => v)) };
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

export async function smoke({ baseUrl, email, password, log = console.log }) {
  const origin = localBaseUrl(baseUrl);
  check(email && password, 'Admin credentials are not configured (APP_ADMIN_EMAIL, APP_ADMIN_PASSWORD)');
  let token = null;
  const results = [];

  async function call(method, path, { body, auth = token } = {}) {
    const headers = {};
    if (auth) headers.Authorization = `Bearer ${auth}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    // A redirect could carry the credentials to another host.
    const response = await fetch(origin + path, {
      method,
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(60_000),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    let json = null;
    try {
      json = JSON.parse(bytes.toString('utf8'));
    } catch {
      /* empty or non-JSON body */
    }
    return { status: response.status, type: response.headers.get('content-type') ?? '', bytes, data: json?.data };
  }

  async function expect(status, method, path, options) {
    const response = await call(method, path, options);
    const allowed = [status].flat();
    check(allowed.includes(response.status), `${method} ${path}: expected ${allowed.join('/')}, got ${response.status}`);
    return response;
  }
  const data = async (method, path, options) => (await expect(200, method, path, options)).data;
  const list = (filter = {}) => data('POST', `${API}/all`, { body: { pageNo: 1, pageSize: 100, ...filter } });

  async function step(name, run) {
    try {
      const note = await run();
      results.push({ name, ok: true });
      log(`PASS  ${name}${note ? ` (${note})` : ''}`);
      return true;
    } catch (error) {
      results.push({ name, ok: false, error: error.message });
      log(`FAIL  ${name}: ${error.message}`);
      return false;
    }
  }
  const done = () => {
    const failed = results.filter((r) => !r.ok).length;
    log(`${results.length - failed} passed, ${failed} failed`);
    return { passed: results.length - failed, failed, results };
  };

  await step('unauthorized access is rejected', async () => {
    for (const auth of [null, 'not-a-token']) {
      await expect([401, 403], 'POST', `${API}/all`, { body: {}, auth });
      await expect([401, 403], 'GET', `${API}/${NO_SUCH_ID}`, { auth });
      await expect([401, 403], 'POST', `${API}/import`, { auth });
    }
  });

  const signedIn = await step('admin sign-in', async () => {
    token = (await data('POST', '/api/v1/auth/login', { body: { email, password } }))?.accessToken;
    check(token, 'no access token returned');
  });
  if (!signedIn) return done();

  await step('evidence import is idempotent', async () => {
    const first = await data('POST', `${API}/import`);
    check(Array.isArray(first.unknownSlugs), 'unknownSlugs is not a list');
    const second = await data('POST', `${API}/import`);
    check(second.imported === 0 && second.retestFlagged === 0, `second import changed ${second.imported} tools`);
    return `imported ${first.imported}, unchanged ${first.unchanged}, unknown ${first.unknownSlugs.length}`;
  });

  let page;
  let manualPassed;
  await step('listing', async () => {
    page = await list();
    check(page.content.length > 0, 'the listing is empty');
    check(page.totalElements >= page.content.length, 'the total is smaller than the page');
    manualPassed = (await list({ manualStatus: 'PASSED' })).totalElements;
    return `${page.totalElements} tools, manual passed ${manualPassed}`;
  });
  if (!page?.content.length) return done();

  // An untouched tool, so that even a server bug could not overwrite a real review.
  let row;
  await step('filters', async () => {
    for (const [field, value] of [['manualStatus', 'NOT_TESTED'], ['automatedStatus', 'PASSED']]) {
      const filtered = await list({ [field]: value });
      check(filtered.content.every((r) => r[field] === value), `${field} filter returned other rows`);
      if (field === 'manualStatus') row = filtered.content[0];
    }
    const sample = page.content[0];
    check((await list({ search: sample.slug })).content.some((r) => r.toolId === sample.toolId), 'search misses a slug');
    check((await list({ categorySlug: 'no-such-category' })).totalElements === 0, 'unknown category matched tools');
    await list({ quickFilter: 'NEED_MY_REVIEW', sortBy: 'name', sortDirection: 'ASC' });
  });
  const sample = row ?? page.content[0];
  const path = `${API}/${sample.toolId}`;

  let detail;
  await step('detail', async () => {
    detail = await data('GET', path);
    check(detail.toolId === sample.toolId && detail.slug === sample.slug, 'detail is for another tool');
    check(Array.isArray(detail.applicable) && detail.applicable.length > 0, 'no checklist items');
    check(detail.applicable.every((k) => k in detail.checklist), 'checklist misses an applicable item');
    check(detail.automatedEvidence?.status, 'no automated evidence block');
    await expect(404, 'GET', `${API}/${NO_SUCH_ID}`);
  });

  await step('validation errors', async () => {
    await expect(400, 'POST', `${API}/all`, { body: { pageSize: 500 } });
    await expect(400, 'POST', `${API}/all`, { body: { categorySlug: 'Not A Slug' } });
    await expect(400, 'POST', `${API}/all`, { body: { manualStatus: 'NOPE' } });
    await expect(400, 'POST', `${API}/bulk`, { body: { toolIds: [], action: 'RETEST' } });
    await expect(400, 'POST', `${API}/bulk`, { body: { toolIds: [NO_SUCH_ID], action: 'APPROVE' } });
  });

  await step('bulk action on an unknown tool changes nothing', async () => {
    const result = await data('POST', `${API}/bulk`, {
      body: { toolIds: [NO_SUCH_ID], action: 'SET_PRIORITY', priority: 'LOW' },
    });
    check(result.processed === 0 && result.skipped === 1, 'an unknown tool was processed');
  });

  // Manual writes are only attempted on an untested tool whose current version is known.
  await step('stale version and invalid reviews are rejected', async () => {
    check(row && detail, 'no untested tool with a readable detail: not attempted');
    const review = { version: detail.version, draft: false, confirmedPersonally: false, retestRequired: false };
    // Stop at the first request that is not rejected.
    await expect(409, 'PUT', `${path}/manual`, {
      body: { ...review, version: detail.version + 1000, status: 'IN_PROGRESS', draft: true },
    });
    await expect(400, 'PUT', `${path}/manual`, { body: { ...review, version: null, status: 'IN_PROGRESS' } });
    await expect(400, 'PUT', `${path}/manual`, { body: { ...review, status: 'FAILED', remarks: 'no' } });
    await expect(400, 'PUT', `${path}/manual`, { body: { ...review, status: 'PASSED' } });
  });

  await step('the tool and the manual totals are unchanged', async () => {
    check(detail, 'nothing to compare with');
    const after = await data('GET', path);
    for (const key of ['version', 'manualStatus', 'testedBy', 'priority']) {
      check(after[key] === detail[key], `${key} changed`);
    }
    const now = (await list({ manualStatus: 'PASSED' })).totalElements;
    check(now === manualPassed, 'manual totals changed');
  });

  return done();
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = settings();
  const flag = process.argv.indexOf('--base-url');
  const baseUrl =
    (flag > 0 && process.argv[flag + 1]) || env.SMOKE_API_URL || env.PUBLIC_API_URL || 'http://localhost:8081';
  smoke({ baseUrl, email: env.APP_ADMIN_EMAIL, password: env.APP_ADMIN_PASSWORD })
    .then(({ failed }) => (process.exitCode = failed ? 1 : 0))
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 2;
    });
}
