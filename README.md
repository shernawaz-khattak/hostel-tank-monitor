# Hostel Tank Monitor

![Hostel tank monitoring system with sensor, simulator and dashboard](docs/diagrams/hardware.svg)

## About the project

A local water-tank dashboard for a hostel warden and students. A low rooftop tank can interrupt water service during morning demand. An inlet pump that ignores a stop request can spill water even when the controller believes filling should have stopped. This project demonstrates both situations with a working simulator and a separate ESP32 telemetry input.

### Built with

React and esbuild power the dashboard. Express runs the HTTP API and streams live updates using Server-Sent Events. Node.js 24 provides SQLite storage. The ESP32 telemetry sketch uses Arduino C++.

## Getting started

1. Install Node.js **24 LTS** with npm. Confirm with `node -v`. SQLite is included in Node 24.
2. Clone this repository or extract the ZIP and open a terminal in the folder containing `package.json`.
3. Install the locked dependencies once, then start the application.

```sh
npm ci
npm start
```

Open **http://127.0.0.1:3000**. The same command builds the React frontend and starts Express, SQLite and the simulator. The first install needs internet. The installed demo and its fonts, charts and diagrams run offline. Stop with Ctrl+C. Run `npm start` again to resume. A message about an optional missing .env file or Node’s experimental SQLite API can appear on some Node 24 releases.

## Usage

| Access | How to enter | Available actions |
|---|---|---|
| Student | Open the dashboard | Read levels, chart, alerts, history and diagrams. Select a source or time window. |
| Warden | Click **Warden sign in** | All student actions, plus manual controls, demo scenarios, thresholds, calibration and alert acknowledgement. |
| Local demo account | Username **warden** and password **HostelDemo25!** | Available on the default loopback binding. |

The dashboard opens on the ESP32 tank. Until a device sends telemetry, it shows an offline notice. For the demonstration, select **Simulation** in the data source menu, open **Control room**, choose **30×**, then **Morning peak usage** for the first demonstration. Return to **Overview** to watch the tank and chart. **System guide** opens four diagrams and the printable project guide.

## System architecture

The simulator and ESP32 each have their own readings, settings and alert history. Express validates incoming measurements, stores them in SQLite and streams the latest state to the dashboard. Warden pump commands affect the simulator only.

![System architecture from tank simulator and ESP32 through Express and SQLite to the React dashboard](docs/diagrams/architecture.svg)

[Architecture details and editable diagrams](docs/architecture.md) · [API reference](docs/api.md)

## Circuit diagram

![Proposed bench circuit showing the ESP32, ultrasonic sensor, feedback contact and optional relay indicator](docs/diagrams/circuit.svg)

The firmware reads the US-100 sensor and can report independent pump feedback. The proposed relay branch drives a bench indicator. Its jumper stays open during telemetry use. Physical hardware commissioning is pending.

### Components and their uses

| Component | Use in the bench design |
|---|---|
| ESP32-DevKitC V4 | Times the ultrasonic echo and sends readings over Wi-Fi. |
| US-100 ultrasonic sensor | Measures the distance between the sensor and the water surface. |
| Optional dry contact and 10 kΩ pull-up | Provide independent running or stopped feedback on GPIO32. |
| JP1, AO3400A, 330 Ω resistor and 100 kΩ pull-down | Isolate the optional driver and set its default gate state. |
| G5V-1-DC5 relay and 1N4007 diode | Switch the bench indicator and suppress the coil transient. |
| LED, 1 kΩ resistor and regulated 5 V supply | Provide a visible load for the relay demonstration. |

[Full component list, pin assignments and calibration](docs/hardware.md) · [Hardware block diagram](docs/diagrams/hardware.svg) · [Control logic](docs/diagrams/control.svg)

## Project map

| Location | Purpose |
|---|---|
| `frontend/` | React dashboard, vector tank, trend chart, controls, alert log and system guide |
| `backend/model.js` | Mass balance, controller, sensor calibration and input validation |
| `backend/store.js`, `backend/schema.sql` | SQLite transactions, simulation clock, event history and alert lifecycle |
| `backend/http.js`, `backend/server.js` | Express routes, authentication, live SSE and process lifecycle |
| `docs/public/engineering-guide.pdf` | Printable architecture, circuit, operating logic and presentation guide |
| `docs/architecture.md`, `docs/diagrams/` | Three editable Mermaid diagrams and four standalone vector drawings |
| `docs/hardware.md`, `hardware/HostelTankTelemetry/` | Bench wiring, bill of materials, calibration and monitor-only Arduino sketch |
| `docs/api.md`, `docs/verification.md`, `docs/demo.md` | API contract, verification record and timed demonstration |
| `tests/` | Automated controller, persistence, telemetry and HTTP/permission tests |

## How it operates

The simulator and hardware inputs both produce a device ID, UTC measurement time, level or distance, and pump feedback. Each source has its own settings, readings, events and alerts. The backend writes a transaction and sends the latest state to browsers with Server-Sent Events. The UI reads history from the same database. Times on the dashboard use the viewing computer’s local timezone.

**Simulation model.** The initial capacity is 1,000 L. A running inlet supplies 40 L/min. Normal student use is 1.5 L/min, peak use is 12 L/min, and the refill and stuck scenarios draw 2 and 1 L/min respectively. For each interval, volume changes by (actual inflow − demand) × elapsed model minutes. Volume stays between zero and capacity. Any excess becomes cumulative spilled liters. A stuck-on pump keeps supplying water after a Stop command. The simulator splits time steps at controller thresholds so acceleration preserves the exact switch level.

**Default rules.** Critical low is at or below 10%. Automatic filling starts at or below 25% and stops at or above 85%. Between those two values the controller remembers its previous state. At or above 95%, either mode commands Stop. An offline sensor disarms the simulated pump and blocks manual restart. The warden can change limits, capacity and the timeout. Changes in capacity preserve the fill fraction. Historical levels retain their original measurements.

**Clocks and history.** The simulator advances model time at 1×, 10×, 30× or 60×; the ESP32 uses real UTC time. The sensor-offline timer always uses wall time (8 seconds by default). The simulator pauses when the server is stopped. On first launch, the simulator replays a day of normal operation so the 24-hour chart already contains real model observations and pump transitions. The ESP32 history starts empty. Scenario changes break the plotted line and reset the starting level, except disconnection, which holds the last visible measurement. Choose Normal operation to reconnect. Speed and cumulative spill survive scenario changes.

**Reading the chart.** A triangle marks reported pump start; a square marks reported stop. The chart keeps one measured sample per time bucket and uninterrupted segment, with actual transition events at their recorded levels. Point at the chart for a sample value, or expand **View measured readings** for a keyboard-accessible table. The alert log shows the latest 100 incidents per source. Acknowledging an alert records a response; it resolves when the condition clears. New readings arrive about once per second in simulation; history refreshes every four seconds.

## Configuration and storage

No configuration file is required for the local demo. To change defaults, copy `.env.example` to `.env` (PowerShell: `Copy-Item .env.example .env`; macOS/Linux: `cp .env.example .env`). Edit it and restart the server.

| Setting | Default / meaning |
|---|---|
| HOST / PORT | 127.0.0.1 / 3000. Choose another free port if needed. |
| WARDEN_PASSWORD | Local demo password. Set a private password of at least 12 characters before a network bind. |
| DB_PATH | ./data/tank.sqlite. The directory and schema are created on startup. |
| DEVICE_ID | hostel-esp32-01. Identifies the one configured physical tank sensor. |
| DEVICE_TOKEN | Empty disables ingestion. Set a private token of at least 24 characters to enable it. |
| COOKIE_SECURE | Set true when serving the dashboard through HTTPS. |

There is no external database service. Data survives restart. Stop the process before copying the data directory for a backup. To start a fresh demonstration without deleting existing records, use a new DB_PATH. The MVP retains historical rows on disk, so a permanent installation needs a retention and backup schedule.

## Connect an ESP32 later

1. Follow `docs/hardware.md` for the chosen ESP32 model, sensor, bench circuit, and calibration.
2. Generate a private device token, set DEVICE_ID and DEVICE_TOKEN in .env, and restart. Test the local telemetry endpoint using `docs/api.md`.
3. For an actual board, configure a reachable LAN host and a private warden password. Use a trusted private bench network for HTTP or a TLS reverse proxy with a trusted certificate on shared networks. The firmware must point to the laptop’s reachable address.
4. Copy the firmware secrets template, fill in the network details, flash the telemetry sketch and select **ESP32** on the dashboard. Set its own capacity and calibration in Control room. Check the initial distance and timestamp before filling the test vessel.

The ESP32 endpoint accepts telemetry only. Physical motor commands are disabled in the server and sketch. The bench diagram shows the future transistor/relay interface with an open jumper.

## Verification and presentation

```sh
npm test
```

The suite uses temporary or in-memory databases. See `docs/verification.md` for the release results. Finish with the [three-minute demonstration](docs/demo.md).
