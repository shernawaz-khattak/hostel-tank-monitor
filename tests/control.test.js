import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Monitor } from '../backend/store.js';
import { DEFAULTS, decide, settingsWith, decodeReading, advance } from '../backend/model.js';
const epoch = Date.UTC(2026, 10, 10, 10);
function rig(t, path = ':memory:') {
  let now = epoch;
  const m = new Monitor(path, { now: () => now, seed: false });
  t.after(() => m.close());
  return {
    m,
    set: (a, b) => m.control('sim', a, b),
    state: () => m.snapshot('sim'),
    step: (n = 1) => {
      for (let i = 0; i < n; i++) {
        now += 1000;
        m.tick();
      }
    },
    now: () => now,
  };
}
test('automatic start and stop are inclusive and retain either state between thresholds', () => {
  assert.equal(decide(25, DEFAULTS, false, 'auto'), true);
  assert.equal(decide(85, DEFAULTS, true, 'auto'), false);
  for (const old of [false, true]) assert.equal(decide(50, DEFAULTS, old, 'auto'), old);
});
test('manual mode retains the request below cutoff and disarms at 95% or on stale data', () => {
  assert.equal(decide(94.9, DEFAULTS, true, 'manual'), true);
  assert.equal(decide(95, DEFAULTS, true, 'manual'), false);
  assert.equal(decide(5, DEFAULTS, true, 'manual', true), false);
});
test('invalid threshold order, dimension and delay settings fail atomically', (t) => {
  const r = rig(t);
  for (const patch of [
    { critical: 25 },
    { stop: 25.001 },
    { stop: 96 },
    { fullCm: 190 },
    { capacity: 0 },
    { staleSeconds: 2 },
    { high: '90' },
  ]) {
    assert.throws(() => r.set('settings', patch));
    assert.deepEqual(r.state().settings, DEFAULTS);
  }
  assert.equal(settingsWith(DEFAULTS, { capacity: 1500 }).capacity, 1500);
});
test('accelerated peak scenario crosses 25% and 85% exactly and logs actual transitions', (t) => {
  const r = rig(t);
  r.set('scenario', { scenario: 'peak' });
  r.set('speed', { speed: 30 });
  assert.equal(r.state().pct, 36);
  r.step(18);
  assert.equal(r.state().actual, false);
  r.step(1);
  assert.equal(r.state().actual, true);
  r.step(44);
  const events = r.m.history('sim', 1).events.filter((e) => e.kind === 'reported');
  assert.deepEqual(
    events.map((e) => [e.running, e.pct]),
    [
      [1, 25],
      [0, 85],
    ],
  );
});
test('manual mode cuts off at the high threshold and records the exact stop', (t) => {
  const r = rig(t);
  r.set('mode', { mode: 'manual' });
  r.set('pump', { running: true });
  r.set('speed', { speed: 60 });
  r.step(18);
  assert.equal(r.state().actual, false);
  assert.ok(
    r.m.history('sim', 1).events.some((e) => e.kind === 'reported' && !e.running && e.pct === 95),
  );
});
test('stuck pump ignores Stop, caps level, and conserves spilled volume', (t) => {
  const r = rig(t);
  r.set('scenario', { scenario: 'stuck' });
  r.set('speed', { speed: 60 });
  r.step(4);
  const s = r.state();
  assert.equal(s.command, false);
  assert.equal(s.actual, true);
  assert.equal(s.pct, 100);
  assert.ok(Math.abs(s.spilled - 76) < 1e-8);
  assert.deepEqual(s.alerts.map((a) => a.code).sort(), ['high', 'mismatch']);
  r.set('mode', { mode: 'manual' });
  assert.throws(() => r.set('pump', { running: true }), /blocked/);
});
test('unequal elapsed intervals give equal net water balance', () => {
  const make = () => ({
    mode: 'auto',
    scenario: 'stuck',
    volume: 920,
    actual: true,
    command: false,
    spilled: 0,
    clock: 0,
  });
  const a = make(),
    b = make();
  advance(a, DEFAULTS, 240000, () => {});
  for (const ms of [15000, 65000, 160000]) advance(b, DEFAULTS, ms, () => {});
  assert.deepEqual(a, b);
});
test('offline holds the last measurement, stops the pump and blocks a stale restart', (t) => {
  const r = rig(t);
  r.set('mode', { mode: 'manual' });
  r.set('pump', { running: true });
  r.set('scenario', { scenario: 'offline' });
  const last = r.state();
  r.step(8);
  const s = r.state();
  assert.equal(s.lastReading, last.lastReading);
  assert.equal(s.pct, last.pct);
  assert.equal(s.actual, false);
  assert.equal(s.command, false);
  assert.equal(s.stale, true);
  assert.throws(() => r.set('pump', { running: true }), /blocked/);
  r.set('scenario', { scenario: 'normal' });
  assert.equal(r.state().stale, false);
  assert.ok(r.state().lastReading > last.lastReading);
});
test('one alert per incident, acknowledgment persists until resolution and appears in history', (t) => {
  const r = rig(t);
  r.set('scenario', { scenario: 'refill' });
  const alert = r.state().alerts.find((a) => a.code === 'critical');
  r.set('ack', { id: alert.id });
  r.step(2);
  assert.equal(r.state().alerts.filter((a) => a.code === 'critical').length, 1);
  r.set('speed', { speed: 60 });
  r.step(1);
  const history = r.m.history('sim', 1).alerts.find((a) => a.id === alert.id);
  assert.ok(history.closed);
  assert.ok(history.acknowledged);
});
test('distance calibration, validation and unknown pump feedback', () => {
  const base = { deviceId: 'D', timestamp: new Date(epoch).toISOString(), pumpRunning: null };
  for (const [cm, pct] of [
    [150, 0],
    [82.5, 50],
    [15, 100],
    [10, 100],
    [155, 0],
  ])
    assert.equal(decodeReading({ ...base, distanceCm: cm }, 'D', DEFAULTS).pct, pct);
  for (const bad of [
    { distanceCm: -1 },
    { levelPct: 101 },
    { distanceCm: 15, levelPct: 1 },
    { levelPct: '50' },
    { levelPct: 10, pumpRunning: 'false' },
    { levelPct: 1, timestamp: '2026-02-30T10:00:00Z' },
  ])
    assert.throws(() => decodeReading({ ...base, ...bad }, 'D', DEFAULTS));
});
test('device replay, expired and future telemetry rejected, stale hardware retains its last reading', (t) => {
  const r = rig(t),
    payload = {
      deviceId: 'hostel-esp32-01',
      timestamp: new Date(epoch).toISOString(),
      pumpRunning: true,
      levelPct: 45,
    };
  r.m.telemetry(payload);
  assert.throws(() => r.m.telemetry(payload), /Duplicate/);
  for (const offset of [-9000, 2000])
    assert.throws(() =>
      r.m.telemetry({ ...payload, timestamp: new Date(epoch + offset).toISOString() }),
    );
  r.step(8);
  const s = r.m.snapshot('esp');
  assert.equal(s.stale, true);
  assert.equal(s.pct, 45);
  assert.equal(s.lastReading, epoch);
  assert.ok(r.m.history('esp', 24).readings.every((v) => v.pct === 45));
  assert.notEqual(r.state().pct, 45);
});
test('settings, spill counter, history and acknowledgment survive database reopen', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tank-test-')),
    path = join(dir, 'tank.db');
  try {
    let t = epoch;
    const open = () => new Monitor(path, { now: () => t, seed: false });
    let m = open();
    m.control('sim', 'settings', { capacity: 1200 });
    m.control('sim', 'scenario', { scenario: 'stuck' });
    m.control('sim', 'speed', { speed: 60 });
    for (let i = 0; i < 5; i++) {
      t += 1000;
      m.tick();
    }
    const id = m.snapshot('sim').alerts[0].id;
    m.control('sim', 'ack', { id });
    const before = m.snapshot('sim');
    m.close();
    m = open();
    const after = m.snapshot('sim');
    assert.equal(after.spilled, before.spilled);
    assert.ok(after.spilled > 0);
    assert.equal(after.settings.capacity, 1200);
    assert.ok(after.alerts.find((a) => a.id === id).acknowledged);
    assert.ok(m.history('sim', 24).readings.length);
    m.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('manual pump changes during disconnection appear once in history', (t) => {
  const r = rig(t);
  r.set('mode', { mode: 'manual' });
  r.set('scenario', { scenario: 'offline' });
  const last = r.state().lastReading;
  r.set('pump', { running: true });
  r.set('pump', { running: true });
  r.step(8);
  assert.equal(r.state().lastReading, last);
  assert.deepEqual(
    r.m.history('sim', 1).events.map((e) => [e.kind, e.running]),
    [['command', 1], ['reported', 1], ['command', 0], ['reported', 0]],
  );
});

test('sleep during disconnection pauses the model and expires the pump interlock', (t) => {
  let now = epoch;
  const m = new Monitor(':memory:', { now: () => now, seed: false });
  t.after(() => m.close());
  m.control('sim', 'mode', { mode: 'manual' });
  m.control('sim', 'pump', { running: true });
  m.control('sim', 'scenario', { scenario: 'offline' });
  const before = m.get('sim');
  now += 3600000;
  m.tick();
  const after = m.get('sim');
  for (const key of ['clock', 'volume', 'spilled', 'at', 'received'])
    assert.equal(after[key], before[key], key);
  assert.equal(after.stale, true);
  assert.equal(after.actual, false);
  now += 1000;
  m.tick();
  assert.equal(m.snapshot('sim').clock, before.clock + 1000);
});
