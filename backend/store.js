import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import {
  DEFAULTS,
  SCENARIOS,
  SIM_ID,
  PUMP_LPM,
  DAY,
  advance,
  decide,
  decodeReading,
  levelStatus,
  requireValue,
  settingsWith,
} from './model.js';

export const ALERTS = {
  offline: ['Sensor offline', 'Check sensor power and the telemetry connection.'],
  critical: ['Critically low water', 'Check the supply and confirm the pump is filling the tank.'],
  high: ['Overflow risk', 'Check the inlet and verify the pump has stopped.'],
  mismatch: ['Pump still running', 'A stop was requested. Check the simulated stuck-on pump.'],
};
function initial(source, now) {
  return {
    source,
    settings: { ...DEFAULTS },
    mode: 'auto',
    scenario: 'normal',
    speed: 1,
    volume: 375,
    spilled: 0,
    clock: now,
    tickAt: now,
    received: null,
    at: null,
    pct: null,
    trend: 'Steady',
    command: false,
    actual: false,
    observed: null,
    loggedCommand: false,
    segment: 1,
    stale: source === 'esp',
  };
}
export class Monitor {
  constructor(path, { now = Date.now, seed = true, deviceId = 'hostel-esp32-01' } = {}) {
    this.db = new DatabaseSync(path);
    this.db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
    this.now = now;
    this.deviceId = deviceId;
    this.statements = new Map();
    const t = now();
    for (const source of ['sim', 'esp']) {
      if (this.sql('SELECT 1 FROM streams WHERE source=?').get(source)) continue;
      this.db.exec('BEGIN');
      try {
        const m = initial(source, t);
        this.sql('INSERT INTO streams VALUES(?,?)').run(source, JSON.stringify(m));
        if (source === 'sim') {
          if (seed) {
            m.clock = t - DAY;
            this.simSample(m, m.clock);
            for (let i = 0; i < 288; i++)
              advance(m, m.settings, 300000, (v) => this.simSample(v, Math.round(v.clock)));
          } else this.simSample(m, t);
        } else this.alerts(m);
        this.save(m);
        this.db.exec('COMMIT');
      } catch (e) {
        this.db.exec('ROLLBACK');
        throw e;
      }
    }
    // Simulation is paused while the process is down. Disarm a manual request on restart.
    this.update('sim', (m) => {
      m.tickAt = t;
      if (this.expired(m) && m.mode === 'manual') m.command = false;
      if (this.expired(m)) this.offline(m);
    });
    this.update('esp', (m) => {
      m.clock = t;
      if (this.expired(m)) this.offline(m);
    });
  }
  sql(q) {
    if (!this.statements.has(q)) this.statements.set(q, this.db.prepare(q));
    return this.statements.get(q);
  }
  get(source) {
    requireValue(source === 'sim' || source === 'esp', 'Unknown data source.', 404);
    return JSON.parse(this.sql('SELECT state FROM streams WHERE source=?').get(source).state);
  }
  save(m) {
    this.sql('UPDATE streams SET state=? WHERE source=?').run(JSON.stringify(m), m.source);
  }
  update(source, fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const m = this.get(source);
      fn(m);
      this.save(m);
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
  expired(m) {
    return m.received === null || this.now() - m.received >= m.settings.staleSeconds * 1000;
  }
  event(m, kind, running, pct = m.pct) {
    this.sql('INSERT INTO events(source,at,kind,running,pct) VALUES(?,?,?,?,?)').run(
      m.source,
      Math.round(m.clock),
      kind,
      Number(running),
      pct,
    );
  }
  logCommand(m) {
    if (m.command === m.loggedCommand) return;
    this.event(m, 'command', m.command);
    m.loggedCommand = m.command;
  }
  alerts(m) {
    const codes = {
      offline: m.stale,
      critical: !m.stale && m.pct !== null && m.pct <= m.settings.critical,
      high: !m.stale && m.pct !== null && m.pct >= m.settings.high,
      mismatch: !m.stale && m.source === 'sim' && !m.command && m.observed === true,
    };
    const t = Math.round(m.clock);
    for (const [code, active] of Object.entries(codes)) {
      if (active)
        this.sql('INSERT OR IGNORE INTO alerts(source,code,opened) VALUES(?,?,?)').run(
          m.source,
          code,
          t,
        );
      else
        this.sql('UPDATE alerts SET closed=? WHERE source=? AND code=? AND closed IS NULL').run(
          t,
          m.source,
          code,
        );
    }
  }
  record(m, payload, received) {
    const r = decodeReading(payload, m.source === 'sim' ? SIM_ID : this.deviceId, m.settings);
    const prior = m.pct;
    m.trend =
      prior === null || Math.abs(r.pct - prior) < 0.00001
        ? 'Steady'
        : r.pct > prior
          ? 'Rising'
          : 'Falling';
    if (m.stale) m.segment++;
    m.stale = false;
    Object.assign(m, { pct: r.pct, received, at: r.at });
    const bit = r.actual === null ? null : Number(r.actual);
    this.sql(
      'INSERT INTO readings(source,at,received,pct,liters,actual,segment) VALUES(?,?,?,?,?,?,?)',
    ).run(m.source, r.at, received, r.pct, (r.pct * m.settings.capacity) / 100, bit, m.segment);
    if (r.actual !== null && m.observed !== null && r.actual !== m.observed)
      this.event(m, 'reported', r.actual);
    m.observed = r.actual;
    if (m.source === 'sim') this.logCommand(m);
    this.alerts(m);
  }
  simSample(m, received) {
    this.record(
      m,
      {
        deviceId: SIM_ID,
        timestamp: new Date(Math.round(m.clock)).toISOString(),
        levelPct: Math.min(100, Math.max(0, (100 * m.volume) / m.settings.capacity)),
        pumpRunning: m.actual,
      },
      received,
    );
  }
  offline(m) {
    m.stale = true;
    if (m.source === 'sim') {
      m.command = false;
      this.logCommand(m);
      if (m.actual) this.event(m, 'reported', false);
      m.actual = false;
      m.observed = false;
    }
    this.alerts(m);
  }
  tick() {
    const now = this.now();
    this.update('sim', (m) => {
      const elapsed = Math.max(0, now - m.tickAt);
      m.tickAt = now;
      if (this.expired(m)) this.offline(m);
      // Suspend time across host sleep to avoid replaying unobserved days of pump operation.
      if (elapsed > m.settings.staleSeconds * 1000) {
        if (m.scenario !== 'offline') {
          m.segment++;
          this.simSample(m, now);
        }
        return;
      }
      if (m.scenario === 'offline') {
        m.clock += elapsed * m.speed;
        const rate = (m.actual ? PUMP_LPM : 0) - SCENARIOS.offline.demand;
        const next = m.volume + (rate * elapsed * m.speed) / 60000;
        m.spilled += Math.max(0, next - m.settings.capacity);
        m.volume = Math.max(0, Math.min(m.settings.capacity, next));
        return;
      }
      advance(m, m.settings, elapsed * m.speed, (v) => this.simSample(v, now));
    });
    this.update('esp', (m) => {
      m.clock = now;
      if (!m.stale && this.expired(m)) this.offline(m);
    });
  }
  telemetry(body) {
    this.update('esp', (m) => {
      const r = decodeReading(body, this.deviceId, m.settings);
      const now = this.now();
      requireValue(
        r.at <= now + 1000 && r.at > now - m.settings.staleSeconds * 1000,
        'Stale or future timestamp.',
        422,
      );
      requireValue(m.at === null || r.at > m.at, 'Duplicate or out-of-order timestamp.', 409);
      if (this.expired(m) && !m.stale) this.offline(m);
      m.clock = r.at;
      this.record(m, body, Math.min(now, r.at));
      m.clock = now;
    });
  }
  control(source, action, body) {
    this.update(source, (m) => {
      const now = this.now();
      if (source === 'esp') m.clock = now;
      if (action === 'ack') {
        const done = this.sql(
          'UPDATE alerts SET acknowledged=coalesce(acknowledged,?) WHERE id=? AND source=? AND closed IS NULL',
        ).run(Math.round(m.clock), Number(body.id) || -1, source);
        requireValue(done.changes, 'Active alert not found.', 404);
        return;
      }
      if (action === 'settings') {
        const s = settingsWith(m.settings, body);
        m.volume *= s.capacity / m.settings.capacity;
        m.settings = s;
        if (this.expired(m)) this.offline(m);
        if (source === 'esp' || m.stale || m.scenario === 'offline') {
          this.alerts(m);
          return;
        }
      } else {
        requireValue(source === 'sim', 'Hardware telemetry is monitor-only.', 403);
        if (action === 'scenario') {
          requireValue(
            typeof body.scenario === 'string' && Object.hasOwn(SCENARIOS, body.scenario),
            'Unknown scenario.',
          );
          m.segment++;
          m.scenario = body.scenario;
          m.tickAt = now;
          if (m.scenario === 'offline') return;
          m.mode = 'auto';
          m.command = false;
          const pct = SCENARIOS[m.scenario].initial ?? 68;
          m.volume = (pct * m.settings.capacity) / 100;
        } else if (action === 'speed') {
          requireValue([1, 10, 30, 60].includes(body.speed), 'Choose 1, 10, 30 or 60×.');
          m.speed = body.speed;
          m.tickAt = now;
          return;
        } else if (action === 'mode') {
          requireValue(['auto', 'manual'].includes(body.mode), 'Unknown control mode.');
          if (m.mode !== body.mode && body.mode === 'manual') m.command = false;
          m.mode = body.mode;
        } else if (action === 'pump') {
          requireValue(
            m.mode === 'manual' && typeof body.running === 'boolean',
            'Select manual mode and a valid pump command.',
            409,
          );
          if (body.running)
            requireValue(
              !m.stale && !this.expired(m) && m.pct < m.settings.high,
              'Start blocked by the offline or high-water interlock.',
              409,
            );
          m.command = body.running;
        } else requireValue(false, 'Unknown control.', 404);
      }
      if (m.scenario === 'offline') {
        if (this.expired(m)) this.offline(m);
        else {
          this.logCommand(m);
          if (m.actual !== m.command) {
            m.actual = m.command;
            m.observed = m.actual;
            this.event(m, 'reported', m.actual);
          }
        }
        return;
      }
      const freshScenario = action === 'scenario';
      const stale = !freshScenario && this.expired(m);
      if (stale) {
        this.offline(m);
        return;
      }
      m.command = decide((m.volume * 100) / m.settings.capacity, m.settings, m.command, m.mode);
      m.actual = m.scenario === 'stuck' || m.command;
      this.simSample(m, now);
      if (freshScenario) m.trend = 'Steady';
    });
  }
  snapshot(source) {
    const m = this.get(source);
    const rows = this.sql(
      'SELECT * FROM alerts WHERE source=? AND closed IS NULL ORDER BY id DESC',
    ).all(source);
    return {
      source,
      deviceId: source === 'sim' ? SIM_ID : this.deviceId,
      settings: m.settings,
      clock: Math.round(m.clock),
      lastReading: m.at,
      received: m.received,
      stale: m.stale || this.expired(m),
      pct: m.pct,
      liters: m.pct === null ? null : (m.settings.capacity * m.pct) / 100,
      trend: m.trend,
      status: levelStatus(m.pct, m.settings),
      actual: source === 'sim' ? m.actual : m.observed,
      command: source === 'sim' ? m.command : null,
      mode: source === 'sim' ? m.mode : 'monitor',
      scenario: m.scenario,
      speed: m.speed,
      spilled: source === 'sim' ? m.spilled : null,
      alerts: rows.map((r) => ({ ...r, title: ALERTS[r.code][0], advice: ALERTS[r.code][1] })),
    };
  }
  history(source, hours) {
    const m = this.get(source),
      end = Math.round(m.clock),
      from = end - hours * 3600000;
    // One actual observation per time bucket and uninterrupted segment.
    const readings = this.sql(
      `SELECT at,pct,segment FROM (
      SELECT at,pct,segment,row_number() OVER(PARTITION BY CAST((at-?)/? AS INTEGER),segment ORDER BY at DESC,id DESC) AS n
      FROM readings WHERE source=? AND at BETWEEN ? AND ?) WHERE n=1 ORDER BY at`,
    ).all(from, Math.ceil((hours * 3600000) / 360), source, from, end);
    const events = this.sql(
      'SELECT at,kind,running,pct FROM events WHERE source=? AND at BETWEEN ? AND ? ORDER BY at,id',
    ).all(source, from, end);
    const alerts = this.sql('SELECT * FROM alerts WHERE source=? ORDER BY id DESC LIMIT 100')
      .all(source)
      .map((r) => ({ ...r, title: ALERTS[r.code][0], advice: ALERTS[r.code][1] }));
    return { from, end, readings, events, alerts };
  }
  close() {
    this.db.close();
  }
}
