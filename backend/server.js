import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Monitor } from './store.js';
import { createApp } from './http.js';
const host = process.env.HOST || '127.0.0.1',
  port = Number(process.env.PORT || 3000);
const password = process.env.WARDEN_PASSWORD || 'HostelDemo25!';
if (
  !['localhost', '127.0.0.1', '::1'].includes(host) &&
  (password === 'HostelDemo25!' || password.length < 12)
) {
  throw new Error(
    'Set a private WARDEN_PASSWORD of at least 12 characters before binding to the network.',
  );
}
const path = resolve(process.env.DB_PATH || 'data/tank.sqlite');
mkdirSync(dirname(path), { recursive: true });
const monitor = new Monitor(path, { deviceId: process.env.DEVICE_ID || 'hostel-esp32-01' });
const { app, publish, disconnect } = createApp(monitor, {
  password,
  token: process.env.DEVICE_TOKEN || '',
  secureCookie: process.env.COOKIE_SECURE === 'true',
});
const server = app.listen(port, host, () =>
  console.log('Hostel Tank Monitor is ready at http://' + host + ':' + port),
);
const timer = setInterval(() => {
  monitor.tick();
  publish();
}, 1000);
function stop() {
  clearInterval(timer);
  disconnect();
  server.close(() => {
    monitor.close();
    process.exit(0);
  });
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
