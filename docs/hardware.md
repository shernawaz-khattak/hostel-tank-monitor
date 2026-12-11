# ESP32 bench design and calibration

Start with the [circuit schematic](diagrams/circuit.svg) and [hardware block diagram](diagrams/hardware.svg). The circuit is a proposed low-voltage bench reference. The software was exercised with simulated and HTTP-injected data. Physical hardware has not been commissioned.

## Components

| Designator | Bench component | Purpose |
|---|---|---|
| U1 | ESP32-DevKitC V4 with ESP32-WROOM module, USB powered | Wi-Fi telemetry and timing |
| U2 | US-100 ultrasonic module, 3.3 V supply, rear jumper removed | Trigger/echo distance measurement on the dry bench |
| Q1 | AO3400A logic-level N-channel MOSFET on breakout | Low-side relay-coil driver, specified at 2.5 V gate drive |
| R1 / R2 | 330 Ω in series with gate / 100 kΩ gate-to-source | Gate resistor and default-off pulldown |
| K1 / D1 | Omron G5V-1-DC5 5 V, 30 mA coil / 1N4007 across its coil | Bench signal relay and flyback path. D1 banded end connects to coil +5 V. |
| JP1 | Two-pin jumper, normally open | Disconnects the optional actuator from GPIO25 |
| R3 / S1 | 10 kΩ to 3.3 V / optional voltage-free run-proof contact | Independent pump feedback on GPIO32 |
| R4 / D2 | 1 kΩ / indicator LED | Low-voltage load on K1 normally open contact |
| Supplies | USB for U1, regulated 5 V bench supply for K1 | Tie low-voltage grounds together. Keep the two positive supplies separate. |

## Pin and net schedule

| ESP32 point | Connection |
|---|---|
| 3V3 / GND | US-100 VCC / GND. Use trigger/echo mode. |
| GPIO27 | US-100 Trig/TX |
| GPIO26 | US-100 Echo/RX |
| GPIO25 | Reserved driver signal through open JP1 and R1 to Q1 gate. Firmware keeps this output low. |
| GPIO32 | 10 kΩ pullup to 3.3 V; optional dry contact to GND. Closed means running when enabled. |

Follow the exact part pinout and package orientation on the component datasheet. Q1 source goes to common GND, drain to the low side of K1, and coil high side to +5 V. D1 cathode goes to +5 V and anode to Q1 drain. K1 COM receives the bench +5 V rail and NO feeds R4, then the LED anode. Connect LED cathode to GND. Leave NC unused. The relay’s feedback is distinct from independent proof of motor operation. Without a suitable run-proof contact, publish `pumpRunning: null`.

The G5V-1 is a signal relay for the indicator demonstration. A qualified installer must select the actual motor-rated starter or contactor and protection from the motor nameplate, supply, starting current and local requirements. A real installation also needs an independent high-level cutoff, suitable sensor/enclosure for a humid tank, local dry-run protection and commissioning. The dry-bench US-100 board should stay away from spray. Keep the hardware monitor-only until the site design is complete.

## Calibration

1. Mount the sensor above a still water surface, facing down and clear of tank walls. Use a vessel with a constant horizontal cross-section for the liters calculation.
2. Measure from the **sensor face** to the empty reference and the intended full reference. Average several stable measurements at each point. Preserve the chosen sensor’s clear near-field distance above the full reference.
3. Select **ESP32 → Control room → Tank settings**. Enter measured empty and full distances in centimeters and the usable capacity in liters. Require empty distance greater than full distance.
4. The backend computes `levelPct = clamp(100 × (emptyCm − distanceCm) / (emptyCm − fullCm), 0, 100)`. Liters = capacity × levelPct / 100. For 150 cm empty, 15 cm full and an 82.5 cm reading, expect 50% and 500 L in a 1,000 L tank.
5. Verify at an independently known intermediate volume and near each end. For a tapered or horizontal cylindrical tank, use a calibrated volume curve before relying on the liters estimate. The included model assumes constant area.

## Firmware bring-up

Use the Arduino IDE with the Espressif **esp32** board package and an ESP32 Dev Module or matching classic DevKitC board target. Open `hardware/HostelTankTelemetry/HostelTankTelemetry.ino`. Copy `secrets.example.h` to `secrets.h` alongside it. Match Wi-Fi, URL, DEVICE_ID and DEVICE_TOKEN to the server. Configure an accessible NTP server. For HTTPS, set TLS_CA_PEM to the trusted CA certificate. For private LAN bench testing the template supports HTTP. Set HAS_RUN_PROOF_CONTACT to 1 only after installing an independent dry contact.

Keep JP1 open. Upload the sketch and open Serial Monitor at 115200 baud. It sends a sample approximately every two seconds, skips missing echoes, and reports HTTP status. Confirm a 201 response, an ESP32 reading and sensible calibration. Unplug the sensor and verify the offline warning. Only the simulator changes the pump command.

## Component references

- Espressif DevKitC V4 pinout and board power options. [Board guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html)
- Adafruit US-100 operating modes and supply support. [Sensor guide](https://learn.adafruit.com/ultrasonic-sonar-distance-sensors/overview)
- Alpha and Omega Semiconductor gate-drive specifications and package pinout. [AO3400A datasheet](https://www.aosmd.com/sites/default/files/res/datasheets/AO3400A.pdf)
- Omron low-signal relay coil data and contact type. [G5V-1 datasheet](https://www.marutsu.co.jp/contents/shop/marutsu/datasheet/G5V-1-DC5.pdf)
