import assert from 'node:assert/strict';
import test from 'node:test';
import { CONTAINERS, endpoints, healthCheck } from './health-check.mjs';

const exec = (flyway, state = 'running healthy') => async (args) => (args[0] === 'inspect' ? state : flyway);
const request = (body = { status: 'UP' }, status = 200) => async () => ({ status, json: async () => body });
const failed = async (options) => (await healthCheck({ env: {}, ...options })).filter((r) => !r.ok).map((r) => r.name);

test('healthy stack at V93 passes every check', async () => {
  const results = await healthCheck({ exec: exec('93|0'), request: request(), env: {} });
  assert.equal(results.length, CONTAINERS.length + 3);
  assert.deepEqual(results.filter((r) => !r.ok), []);
});

test('old schema, failed migration and garbage output fail the Flyway check', async () => {
  for (const out of ['92|0', '93|1', 'error']) {
    assert.deepEqual(await failed({ exec: exec(out), request: request() }), ['flyway version >= 93'], out);
  }
});

test('unhealthy containers, a DOWN backend and HTTP errors fail', async () => {
  assert.equal((await failed({ exec: exec('93|0', 'running starting'), request: request() })).length, CONTAINERS.length);
  assert.deepEqual(await failed({ exec: exec('93|0'), request: request({ status: 'DOWN' }) }), ['backend /actuator/health']);
  assert.equal((await failed({ exec: exec('93|0'), request: request({}, 503) })).length, 2);
});

test('command and request errors are reported without their messages', async () => {
  const boom = async () => {
    throw new Error('PASSWORD=do-not-print');
  };
  const results = await healthCheck({ exec: boom, request: boom, env: {} });
  assert.ok(results.every((r) => !r.ok));
  assert.ok(!JSON.stringify(results).includes('do-not-print'));
});

test('URLs stay on loopback and bad port overrides are rejected', () => {
  assert.ok(endpoints({ BACKEND_PORT: '9001' }).every((e) => new URL(e.url).hostname === '127.0.0.1'));
  assert.throws(() => endpoints({ FRONTEND_PORT: '80@example.com' }), /invalid port/);
});
