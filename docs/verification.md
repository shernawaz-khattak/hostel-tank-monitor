# Verification record

The release was built and exercised on Node.js 24.24.0 against the built-in SQLite engine. A fresh project can run its tests with `npm test`. The tests create isolated databases and use an injected clock so accelerated scenarios repeat deterministically.

| Area | Verified behavior |
|---|---|
| Automatic controller | With peak demand at 30×, the actual start event is recorded at 25%, and the actual stop event at 85%. Both possible prior states hold inside the hysteresis band. |
| Manual controller | Manual requests hold below cutoff, stop at 95%, and a high or stale reading blocks restart. |
| Sensor interruption | After eight wall-clock seconds the last measured level and time are retained, the simulated pump stops, and fresh samples permit recovery. |
| Spill accounting | At 920 L with the pump stuck on, four model minutes at 40 L/min inflow and 1 L/min demand produce 1,000 L stored and 76 L spilled. The controller still commands Stop. |
| Alarms | Critical and overflow checks, mismatch alert, duplicate suppression, acknowledgement and resolution persist in history. |
| Telemetry | Valid distance and direct levels accepted. Invalid levels, bad device IDs, replayed measurements, and stale or future timestamps rejected. Unknown run feedback supported. |
| Access | Public dashboard and SSE work. Student mutations fail. Warden login, logout and cross-origin write rejection verified. Hardware actuation and unauthenticated device writes rejected. |
| Persistence | Settings, alert acknowledgment, readings and cumulative spill survive a database reopen. |
| Frontend | Chromium exercised student and warden views, chart time windows, scene changes, spill display, acknowledgement, offline warning, isolated ESP32 view and diagram loading. Horizontal layout checked at 320 px and 390 px mobile widths and at desktop width. |

**Automated result:** 18 tests passed, 0 failed. Test files are in `tests/`. The guide and its four drawings are served locally by the app. The sample telemetry path works without an ESP32.

The reference firmware and circuit have not been tested on a physical board or installed motor. Bench measurement, sensor suitability in the actual tank, electrical protections and on-site commissioning remain hardware-stage work.
