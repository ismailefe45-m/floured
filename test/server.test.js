import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../server.mjs';

const run = async (options, use) => { const app = createApp(options); await new Promise((d) => app.listen(0, '127.0.0.1', d)); try { await use(`http://127.0.0.1:${app.address().port}`); } finally { app.close(); app.closeAllConnections(); } };

test('mints a session without showing the key, and limits each visitor', () => {
  const calls = [];
  const fake = async (url, init) => { calls.push({ url, init }); return Response.json({ client_secret: { value: 's8k_cs_x' }, ice_servers: [] }); };
  return run({ key: 's8k_sk_hidden', fetch: fake, perIpHourly: 2 }, async (base) => {
    const first = await fetch(`${base}/api/session?mode=camera`, { method: 'POST' }); const body = await first.text();
    assert.equal(first.status, 200); assert.ok(!body.includes('hidden')); assert.equal(JSON.parse(body).secret, 's8k_cs_x');
    assert.equal(calls[0].init.headers['sign-speak-beta'], 'sign-activity-detection');
    await fetch(`${base}/api/session?mode=sample`, { method: 'POST' });
    assert.equal(calls[1].init.headers['sign-speak-beta'], undefined); assert.equal(JSON.parse(calls[1].init.body).session.slr.sign_activity_detection, undefined);
    assert.equal((await fetch(`${base}/api/session`, { method: 'POST' })).status, 429); assert.equal(calls.length, 2);
  });
});

test('works without a key, and serves only the public folder', () => run({}, async (base) => {
  assert.deepEqual(await (await fetch(`${base}/api/status`)).json(), { live: false });
  assert.equal((await fetch(`${base}/api/session`, { method: 'POST' })).status, 503);
  assert.equal((await fetch(base)).status, 200);
  for (const p of ['/..%2fserver.mjs', '/..%2f.env', '/%E0%A4%A']) assert.ok([400, 403, 404].includes((await fetch(base + p)).status), p);
}));
