const token = process.env.DEVICE_TOKEN || '';
if (token.length < 24)
  throw new Error('Configure DEVICE_TOKEN in .env and restart the server first.');
const res = await fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/telemetry', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
  body: JSON.stringify({
    deviceId: process.env.DEVICE_ID || 'hostel-esp32-01',
    timestamp: new Date().toISOString(),
    distanceCm: 82.5,
    pumpRunning: null,
  }),
});
console.log(res.status, await res.text());
if (!res.ok) process.exitCode = 1;
