import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { csvRecords, localBaseUrl, settings, smoke } from './smoke-test-management.mjs';

const EMAIL = 'admin@example.test';
const PASSWORD = 'mock-only-value';
const ID = '11111111-1111-1111-1111-111111111111';

/** A tiny stand-in for the backend. `bug` switches one behaviour off. */
async function mock(bug) {
  const tool = { toolId: ID, slug: 'demo', version: 3, manualStatus: 'NOT_TESTED', automatedStatus: 'PASSED',
    testedBy: null, priority: null, hasAttachment: false };
  let imports = 0;
  const accepted = [];
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString('utf8');
    const body = req.headers['content-type']?.startsWith('application/json') ? JSON.parse(raw) : {};
    const send = (status, data) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ success: status < 400, data }));
    };
    if (req.url === '/api/v1/auth/login') {
      return body.email === EMAIL && body.password === PASSWORD ? send(200, { accessToken: 'good' }) : send(401);
    }
    if (req.headers.authorization !== 'Bearer good' && bug !== 'open') return send(401);
    const path = req.url.replace('/api/v1/admin/tool-testing', '');
    const matches = (!body.manualStatus || body.manualStatus === tool.manualStatus)
      && !body.categorySlug;
    if (path === '/import') {
      return send(200, { imported: imports++ ? 0 : 1, unchanged: 0, unknownSlugs: [], retestFlagged: 0 });
    }
    if (path === '/all') {
      if (body.pageSize > 100 || /[^a-z0-9-]/.test(body.categorySlug ?? '') || body.manualStatus === 'NOPE') {
        return send(400);
      }
      return send(200, { content: matches ? [tool] : [], totalElements: matches ? 1 : 0 });
    }
    if (path === '/stats') {
      return send(200, { total: matches ? 1 : 0, manualPassed: tool.manualStatus === 'PASSED' ? 1 : 0,
        manualFailed: 0, automatedPercent: 100, manualPercent: 0, overallPercent: 0 });
    }
    if (path === '/bulk') {
      if (!body.toolIds.length || body.action === 'APPROVE') return send(400);
      return send(200, { processed: 0, skipped: 1 });
    }
    if (path === '/export') {
      res.writeHead(200, { 'content-type': 'text/csv;charset=UTF-8' });
      return res.end('\uFEFF"Tool ID","Slug","Automated status","Manual status","Overall status"\r\n'
        + `"${ID}","demo","PASSED","NOT_TESTED","a ""quoted""\nvalue"\r\n`);
    }
    if (path === `/${ID}`) {
      return send(200, { ...tool, applicable: ['fn.load'], checklist: { 'fn.load': 'NOT_TESTED' },
        automatedEvidence: { status: 'PASSED' } });
    }
    if (path === `/${ID}/history`) return send(200, []);
    if (path === `/${ID}/attachment`) return send(415);
    if (path === `/${ID}/manual`) {
      if (body.version !== null && body.version !== tool.version && bug !== 'stale') return send(409);
      const invalid = body.version === null || (!body.draft && ['FAILED', 'PASSED'].includes(body.status));
      if (invalid && bug !== 'approves') return send(400);
      accepted.push(body);
      tool.manualStatus = body.draft ? 'IN_PROGRESS' : body.status;
      tool.version++;
      return send(200, tool);
    }
    return send(404);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, accepted, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

async function run(bug, password = PASSWORD) {
  const { server, accepted, baseUrl } = await mock(bug);
  const lines = [];
  try {
    const result = await smoke({ baseUrl, email: EMAIL, password, log: (line) => lines.push(line) });
    return { ...result, accepted, output: lines.join('\n') };
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

const failedSteps = (r) => r.results.filter((s) => !s.ok).map((s) => s.name);

test('passes against a correct server, writes no manual result and prints no credentials', async () => {
  const r = await run();
  assert.deepEqual(failedSteps(r), []);
  assert.equal(r.accepted.length, 0);
  assert.ok(!r.output.includes(EMAIL) && !r.output.includes(PASSWORD) && !r.output.includes('good'));
});

test('reports an accepted stale version and sends no further review', async () => {
  const r = await run('stale');
  assert.ok(failedSteps(r).includes('stale version and invalid reviews are rejected'));
  assert.ok(failedSteps(r).includes('the tool and the manual totals are unchanged'));
  assert.equal(r.accepted.length, 1);
  assert.equal(r.accepted[0].draft, true);
});

test('reports a server that accepts invalid reviews', async () => {
  const r = await run('approves');
  assert.ok(failedSteps(r).includes('stale version and invalid reviews are rejected'));
  assert.equal(r.accepted.length, 1);
  assert.notEqual(r.accepted[0].status, 'PASSED');
});

test('reports open access', async () => {
  assert.deepEqual(failedSteps(await run('open')), ['unauthorized access is rejected']);
});

test('stops when sign-in fails', async () => {
  const r = await run(undefined, 'wrong');
  assert.deepEqual(failedSteps(r), ['admin sign-in']);
  assert.equal(r.results.length, 2);
});

test('refuses other hosts', async () => {
  for (const url of ['https://example.com', 'http://localhost.example.com', 'http://127.0.0.1@example.com']) {
    assert.throws(() => localBaseUrl(url), /non-local/);
  }
  assert.equal(localBaseUrl('http://localhost:8081/x'), 'http://localhost:8081');
  await assert.rejects(smoke({ baseUrl: 'http://10.0.0.1', email: EMAIL, password: PASSWORD }), /non-local/);
});

test('reads settings: environment over .env over .env.example', () => {
  const dir = mkdtempSync(join(tmpdir(), 'smoke-'));
  try {
    writeFileSync(join(dir, '.env.example'), 'A=1\nB=1\nC=1\n');
    writeFileSync(join(dir, '.env'), 'B="2"\nC=2\n');
    assert.deepEqual(settings(dir, { C: '3' }), { A: '1', B: '2', C: '3' });
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test('parses quoted CSV', () => {
  assert.deepEqual(csvRecords('"a,b","c""d"\r\n"e\nf",\r\n'), [['a,b', 'c"d'], ['e\nf', '']]);
});
