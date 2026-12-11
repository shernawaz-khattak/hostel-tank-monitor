# API and telemetry contract

Use the same origin as the dashboard. JSON errors have an `error` string. Source path keys are `sim` and `esp`. The server derives the source from the trusted ingestion path. A device cannot select the simulator stream.

## Telemetry

`POST /api/telemetry` requires JSON and `Authorization: Bearer <DEVICE_TOKEN>`. The configured physical device ID must match. An empty token disables ingestion. An accepted measurement returns HTTP 201 and `{"accepted":true}`. The simulator uses the same decoder internally with device ID `hostel-sim-01`.

| Field | Type and rules |
|---|---|
| deviceId | String matching DEVICE_ID |
| timestamp | Valid UTC ISO 8601 time with seconds and optional 1–3 fractional digits, ending in Z |
| levelPct | Finite number 0 through 100. Supply exactly one measurement field. |
| distanceCm | Alternative to levelPct. Measured distance in centimeters from sensor to water surface. |
| pumpRunning | true, false, or null when independent feedback is unavailable |

Example payload. Replace the illustrative timestamp with the current UTC time before sending.

```json
{
  "deviceId": "hostel-esp32-01",
  "timestamp": "2026-12-11T08:30:00.000Z",
  "distanceCm": 82.5,
  "pumpRunning": null
}
```

The default calibration converts 82.5 cm to 50% and 500 L. The accepted distance envelope is 2 cm to emptyCm + 10 cm. Values just beyond calibrated endpoints saturate at 0% or 100%. Outside the envelope, the server rejects the sample. Set calibration to the actual tank and sensor range. The server rejects replay or out-of-order timestamps (409), samples older than the configured offline interval and samples more than one second in the future (422). Synchronize the board clock. Device time and receipt time both limit freshness.

## Reproducible laptop test

Generate a token using Node and put its output in DEVICE_TOKEN in .env. Keep the token private.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Restart the app. From the project folder use this cross-platform command. The helper reads the same .env file, creates a fresh timestamp and sends a sample. Use a different PORT in .env if necessary.

```sh
node --env-file=.env scripts/send-sample.js
```

Equivalent curl example for Bash or Git Bash. Enter the same configured token when prompted.

```bash
read -rsp "Device token: " TANK_TOKEN
echo
STAMP=$(node -p 'new Date().toISOString()')
curl --fail-with-body http://127.0.0.1:3000/api/telemetry \
  -H "Authorization: Bearer ${TANK_TOKEN}" \
  -H 'Content-Type: application/json' \
  --data "{\"deviceId\":\"hostel-esp32-01\",\"timestamp\":\"${STAMP}\",\"distanceCm\":82.5,\"pumpRunning\":null}"
unset TANK_TOKEN
```

Choose ESP32 in the dashboard. With default settings the reading expires after 8 seconds. The last known value and time remain visible. Send a new sample to reconnect.

## Browser and control routes

| Method and route | Access | Purpose / example JSON |
|---|---|---|
| GET /api/session | Public | Current browser role |
| POST /api/login | Public | username and password. Sets a random HttpOnly, SameSite=Strict session cookie. |
| POST /api/logout | Session | Revokes the current cookie |
| GET /api/:source/state | Public | Current level, status, pump state, active alerts and configuration |
| GET /api/:source/stream | Public | SSE data messages containing complete current snapshots |
| GET /api/:source/history?hours=24 | Public | 1, 6 or 24 hours of readings and events, plus latest 100 alerts |
| POST /api/:source/control/settings | Warden | Partial settings object, e.g. {"capacity":1200,"high":96} |
| POST /api/:source/control/ack | Warden | {"id":12} for an active alert belonging to that source |
| POST /api/sim/control/scenario | Warden | {"scenario":"peak"} with normal, peak, refill, stuck or offline |
| POST /api/sim/control/speed | Warden | {"speed":30} with 1, 10, 30 or 60 |
| POST /api/sim/control/mode | Warden | {"mode":"manual"} or {"mode":"auto"} |
| POST /api/sim/control/pump | Warden | {"running":true} or {"running":false}. Requires manual mode. |

Source settings keys are capacity, critical, start, stop, high, emptyCm, fullCm and staleSeconds. Enforce 0 ≤ critical < start < stop < high ≤ 100. Keep at least one percentage point between automatic start and stop to avoid rapid cycling. Manual entry starts with the pump stopped. A manual start is refused if the level is stale or at the high cutoff. The ESP32 stream rejects all pump, mode, scenario and speed mutations, including authenticated warden requests. The device token cannot create a warden session. Sessions expire after eight hours or when the server restarts.
