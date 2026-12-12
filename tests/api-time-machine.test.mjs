// Unit tests for the cassette model, matching, simulation and contract
// drift. Run with plain Node: node tests/api-time-machine.test.mjs

import assert from 'node:assert/strict';
import {
  createEntry,
  pathOf,
  matchTemplate,
  findEntry,
  planDelay,
  simulate,
  applyContract,
  serializeCassette,
  parseCassette,
  summarize,
  seedTape,
  SimulatedFailure,
} from '../src/lib/timeMachine.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}
async function checkAsync(name, fn) {
  await fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

check('pathOf extracts the pathname from full URLs and bare paths', () => {
  assert.equal(pathOf('https://api.example.dev/v1/users/42?x=1'), '/v1/users/42');
  assert.equal(pathOf('/v1/status?verbose=1'), '/v1/status');
});

check('template matching captures params and rejects mismatches', () => {
  assert.deepEqual(matchTemplate('/v1/users/:id', '/v1/users/42'), { id: '42' });
  assert.equal(matchTemplate('/v1/users/:id', '/v1/users'), null);
  assert.equal(matchTemplate('/v1/users/:id', '/v1/orders/42'), null);
  assert.equal(matchTemplate('/v1/users/:id', '/v1/users/42/extra'), null);
});

check('findEntry matches method case-insensitively against the tape', () => {
  const tape = seedTape();
  const found = findEntry(tape, 'get', '/v1/users/42');
  assert.ok(found, 'exact recorded path matches');
  assert.equal(found.entry.status, 200);
  // A recorded concrete path is its own template: another id needs the
  // entry path edited to /v1/users/:id first.
  assert.equal(findEntry(tape, 'GET', '/v1/users/7'), null);
  const templated = tape.map((e) => (e.path === '/v1/users/42' ? { ...e, path: '/v1/users/:id' } : e));
  assert.equal(findEntry(templated, 'GET', '/v1/users/7').params.id, '7');
  assert.equal(findEntry(tape, 'DELETE', '/v1/users/42'), null);
  assert.equal(findEntry(tape, 'GET', '/nope'), null);
});

check('planDelay is deterministic under an injected rng', () => {
  assert.equal(planDelay(100, 50, () => 0), 100);
  assert.equal(planDelay(100, 50, () => 0.5), 125);
  assert.equal(planDelay(-5, -10, () => 0.9), 0);
});

await checkAsync('simulate replays the recording with a replay marker', async () => {
  const entry = createEntry({
    method: 'GET', url: 'https://x.dev/a', status: 200,
    headers: { 'content-type': 'application/json' }, body: '{"ok":true}',
  });
  const res = await simulate(entry, { delayMs: 5 });
  assert.equal(res.status, 200);
  assert.equal(res.body, '{"ok":true}');
  assert.equal(res.headers['x-time-machine'], 'replayed');
  assert.ok(res.durationMs >= 4, `took ${res.durationMs}ms`);
});

await checkAsync('simulate can fail as HTTP error, drop, or offline', async () => {
  const entry = createEntry({ method: 'GET', url: 'https://x.dev/a', status: 200, body: '{}' });
  const http = await simulate(entry, { failure: 'http', errorStatus: 503 });
  assert.equal(http.status, 503);
  assert.match(http.body, /Simulated 503/);

  await assert.rejects(simulate(entry, { failure: 'network' }), (e) => e instanceof SimulatedFailure && e.kind === 'network');
  await assert.rejects(simulate(entry, { failure: 'offline' }), (e) => e instanceof SimulatedFailure && e.kind === 'offline');
});

await checkAsync('a recorded network failure replays as a failure', async () => {
  const entry = createEntry({ method: 'GET', url: 'https://x.dev/down', status: 0, error: 'Failed to fetch (CORS)' });
  await assert.rejects(simulate(entry, {}), (e) => e instanceof SimulatedFailure && e.kind === 'recorded');
});

check('contract drift drops, renames and retypes fields', () => {
  const body = JSON.stringify({ user: { id: 42, name: 'Ada' }, active: true });
  assert.equal(JSON.parse(applyContract(body, { mode: 'drop-field', field: 'active' })).active, undefined);
  const renamed = JSON.parse(applyContract(body, { mode: 'rename-field', field: 'user.name', to: 'displayName' }));
  assert.equal(renamed.user.displayName, 'Ada');
  assert.equal(renamed.user.name, undefined);
  const retyped = JSON.parse(applyContract(body, { mode: 'change-type', field: 'user.id' }));
  assert.equal(retyped.user.id, '42');
});

check('contract drift leaves unusable input untouched', () => {
  assert.equal(applyContract('not json', { mode: 'drop-field', field: 'x' }), 'not json');
  const body = '{"a":1}';
  assert.equal(applyContract(body, { mode: 'drop-field', field: 'missing' }), body);
  assert.equal(applyContract(body, null), body);
});

check('cassette serialize and parse round-trips entries', () => {
  const tape = seedTape();
  const parsed = parseCassette(serializeCassette(tape, { name: 'demo' }));
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].path, '/v1/users/42');
  assert.equal(parsed[1].status, 201);
  assert.throws(() => parseCassette('{"app":"other","version":1,"entries":[]}'), /Not an API Time Machine/);
  assert.throws(() => parseCassette('nope'), /not valid JSON/);
  assert.throws(() => parseCassette('{"app":"api-time-machine","version":9,"entries":[]}'), /Unsupported/);
});

check('summarize counts entries, errors and bytes', () => {
  const tape = seedTape();
  const summary = summarize(tape);
  assert.equal(summary.count, 3);
  assert.equal(summary.errors, 0);
  assert.ok(summary.bytes > 0);
  const withError = [...tape, createEntry({ method: 'GET', url: 'https://x.dev/bad', status: 500, body: '{}' })];
  assert.equal(summarize(withError).errors, 1);
});

console.log(`\nAll ${passed} checks passed.`);
