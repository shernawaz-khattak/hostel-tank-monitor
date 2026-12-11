# Three-minute demonstration

Use the simulator, default thresholds and a 1,000 L tank. Open the dashboard before presenting. Note the current total spilled so the new incident can be measured by the change in that counter.

| Time | Action | What to show or say |
|---|---|---|
| 0:00–0:20 | Open Overview. Point to the tank, pump feedback and active alerts. | “Students need water during peak hours. At a glance we can see the liters available, whether the inlet is running and whether someone needs to act.” |
| 0:20–0:40 | Sign in as warden. Open Control room. Select 30×, then Morning peak usage. Return to Overview and choose 1h. | “We start at 36%, with students drawing 12 L/min. The tank is falling while the pump is stopped.” |
| 0:40–1:05 | Watch the percentage and pump feedback. | About 18 seconds after selecting the scenario, the tank reaches 25% (250 L). The pump starts, shown by the start triangle. Pump inflow of 40 L/min now exceeds demand. |
| 1:05–1:40 | Stay on Overview. Point to the upper switching point on the chart. | About 43 seconds after starting, the running pump reaches 85% (850 L). The controller stops it. The square records the stop at exactly 85% even if the next visible sample is slightly lower. |
| 1:40–2:10 | Return to Control room. Select Pump stuck on at 30×. | “The controller commands Stop, but feedback says Running.” The tank starts at 92%, crosses the high alarm, reaches 100% in about four seconds, and spills about 19.5 L per real second after that. Point to the spilled-liter counter. |
| 2:10–2:35 | Open Alert log and acknowledge the stuck-pump alert. | “Acknowledgement shows someone has seen the fault. It stays active while the pump ignores the command.” |
| 2:35–2:50 | Select Normal operation, then Sensor disconnection. Return to Overview. | After eight real seconds the offline warning appears. The level and its measurement time stay visible. |
| 2:50–3:00 | Select Normal operation to reconnect, and restore speed to 1×. | “The system is online again. We can demonstrate the full sequence here and later use the same dashboard with our ESP32 sensor.” |
