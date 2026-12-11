import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Monitor } from '../backend/store.js';
import { createApp } from '../backend/http.js';
const password = 'local-test-password',
  token = 'local-test-token-123456789';
async function server(t, deviceToken = token) {
  const m = new Monitor(':memory:', { seed: false }),
    { app, disconnect } = createApp(m, { password, token: deviceToken });
  const s = app.listen(0, '127.0.0.1');
  await once(s, 'listening');
  t.after(async () => {
    disconnect();
    s.closeAllConnections();
    await new Promise((r) => s.close(r));
    m.close();
  });
  const base = 'http://127.0.0.1:' + s.address().port + '/api/';
  const post = (path, body, headers = {}) =>
    fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  async function login() {
    const res = await post('login', { username: 'warden', password });
    assert.equal(res.status, 200);
    return res.headers.get('set-cookie').split(';')[0];
  }
  return { m, base, post, login };
}
test('students can read state, history and live updates but cannot issue any controls', async (t) => {
  const { base, post } = await server(t);
  for (const path of ['sim/state', 'sim/history?hours=24', 'esp/state'])
    assert.equal((await fetch(base + path)).status, 200);
  const ac = new AbortController();
  const stream = await fetch(base + 'sim/stream', { signal: ac.signal });
  const data = await stream.body.getReader().read();
  assert.match(new TextDecoder().decode(data.value), /"source":"sim"/);
  ac.abort();
  for (const a of ['pump', 'settings', 'ack', 'scenario', 'speed', 'mode'])
    assert.equal((await post('sim/control/' + a, {})).status, 401);
});
test('warden session enables changes, rejects cross-origin writes and is revoked on logout', async (t) => {
  const { post, login } = await server(t);
  assert.equal((await post('login', { username: 'warden', password: 'incorrect' })).status, 401);
  const cookie = await login();
  assert.equal((await post('sim/control/settings', { capacity: 1250 }, { cookie })).status, 200);
  assert.equal(
    (
      await post(
        'sim/control/mode',
        { mode: 'manual' },
        { cookie, origin: 'https://other.invalid' },
      )
    ).status,
    403,
  );
  await post('logout', {}, { cookie });
  assert.equal((await post('sim/control/speed', { speed: 60 }, { cookie })).status, 401);
});
test('device authentication, isolated source history and monitor-only control boundary', async (t) => {
  const { post, login, base } = await server(t),
    body = {
      deviceId: 'hostel-esp32-01',
      timestamp: new Date().toISOString(),
      levelPct: 14,
      pumpRunning: null,
    };
  assert.equal((await post('telemetry', body)).status, 401);
  assert.equal(
    (
      await post(
        'telemetry',
        { ...body, deviceId: 'hostel-sim-01' },
        { authorization: 'Bearer ' + token },
      )
    ).status,
    400,
  );
  assert.equal((await post('telemetry', body, { authorization: 'Bearer ' + token })).status, 201);
  assert.equal((await post('telemetry', body, { authorization: 'Bearer ' + token })).status, 409);
  const cookie = await login();
  for (const a of ['pump', 'scenario', 'mode', 'speed'])
    assert.equal((await post('esp/control/' + a, {}, { cookie })).status, 403);
  assert.equal((await (await fetch(base + 'esp/state')).json()).pct, 14);
  assert.notEqual((await (await fetch(base + 'sim/state')).json()).pct, 14);
});
test('empty device token disables ingestion and invalid history windows are rejected', async (t) => {
  const { post, base } = await server(t, '');
  assert.equal((await post('telemetry', {})).status, 503);
  assert.equal((await fetch(base + 'sim/history?hours=-1')).status, 400);
});
