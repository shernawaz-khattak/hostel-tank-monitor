import express from 'express';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { resolve } from 'node:path';
import { requireValue } from './model.js';

function matches(a, b) {
  const hash = (v) => createHash('sha256').update(String(v)).digest();
  return timingSafeEqual(hash(a), hash(b));
}
export function createApp(monitor, { password, token = '', secureCookie = false }) {
  const app = express(),
    sessions = new Map(),
    attempts = new Map(),
    clients = new Map();
  const ttl = 8 * 3600000;
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'",
    });
    if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
    if (req.method === 'POST' && req.headers.origin) {
      try {
        requireValue(new URL(req.headers.origin).host === req.get('host'), 'Origin rejected.', 403);
      } catch {
        return res.status(403).json({ error: 'Origin rejected.' });
      }
    }
    next();
  });
  app.use(express.json({ limit: '8kb' }));
  function session(req) {
    return /(?:^|;\s*)tank_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
  }
  const isWarden = (req) => (sessions.get(session(req)) || 0) > Date.now();
  function publish() {
    const cache = new Map();
    for (const [res, source] of clients) {
      if (!cache.has(source)) cache.set(source, JSON.stringify(monitor.snapshot(source)));
      if (res.writableLength > 256000) {
        res.destroy();
        continue;
      }
      res.write('data: ' + cache.get(source) + '\n\n');
    }
  }
  app.get('/api/session', (req, res) => res.json({ warden: isWarden(req) }));
  app.post('/api/login', (req, res) => {
    const now = Date.now();
    for (const [key, until] of sessions) if (until <= now) sessions.delete(key);
    for (const [key, slot] of attempts) if (slot.until <= now) attempts.delete(key);
    const ip = req.socket.remoteAddress;
    const slot = attempts.get(ip) || { count: 0, until: now + 60000 };
    requireValue(slot.count < 8, 'Too many attempts. Try again in one minute.', 429);
    if (req.body?.username !== 'warden' || !matches(req.body?.password ?? '', password)) {
      slot.count++;
      attempts.set(ip, slot);
      requireValue(false, 'Incorrect username or password.', 401);
    }
    attempts.delete(ip);
    sessions.delete(session(req));
    const key = randomBytes(32).toString('hex');
    sessions.set(key, now + ttl);
    res
      .cookie('tank_session', key, {
        httpOnly: true,
        sameSite: 'strict',
        secure: secureCookie,
        maxAge: ttl,
      })
      .json({ warden: true });
  });
  app.post('/api/logout', (req, res) => {
    sessions.delete(session(req));
    res.clearCookie('tank_session').json({ warden: false });
  });
  app.get('/api/:source/state', (req, res) => res.json(monitor.snapshot(req.params.source)));
  app.get('/api/:source/history', (req, res) => {
    const hours = Number(req.query.hours || 24);
    requireValue([1, 6, 24].includes(hours), 'Use a 1, 6 or 24 hour window.');
    res.json(monitor.history(req.params.source, hours));
  });
  app.get('/api/:source/stream', (req, res) => {
    const state = monitor.snapshot(req.params.source);
    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    res.write('retry: 2000\ndata: ' + JSON.stringify(state) + '\n\n');
    clients.set(res, req.params.source);
    res.on('close', () => clients.delete(res));
  });
  app.post('/api/telemetry', (req, res) => {
    requireValue(token.length >= 24, 'Device ingestion has not been configured.', 503);
    requireValue(
      matches(req.get('authorization') || '', 'Bearer ' + token),
      'Invalid device credential.',
      401,
    );
    monitor.telemetry(req.body);
    publish();
    res.status(201).json({ accepted: true });
  });
  app.post('/api/:source/control/:action', (req, res) => {
    requireValue(isWarden(req), 'Sign in as warden to make changes.', 401);
    requireValue(
      req.is('application/json') &&
        req.body &&
        typeof req.body === 'object' &&
        !Array.isArray(req.body),
      'Send a JSON object.',
    );
    monitor.control(req.params.source, req.params.action, req.body);
    publish();
    res.json(monitor.snapshot(req.params.source));
  });
  app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));
  app.use('/diagrams', express.static(resolve('docs/diagrams')));
  app.use('/guide', express.static(resolve('docs/public')));
  app.use(express.static(resolve('dist')));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const code = err.status || 500;
    if (code >= 500 && code !== 503) console.error(err);
    res.status(code).json({ error: code === 500 ? 'Internal server error.' : err.message });
  });
  return {
    app,
    publish,
    disconnect: () => {
      for (const res of clients.keys()) res.end();
    },
  };
}
