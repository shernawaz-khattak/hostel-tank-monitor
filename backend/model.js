export const DEFAULTS = {
  capacity: 1000,
  critical: 10,
  start: 25,
  stop: 85,
  high: 95,
  emptyCm: 150,
  fullCm: 15,
  staleSeconds: 8,
};
export const SCENARIOS = {
  normal: { name: 'Normal operation', demand: 1.5 },
  peak: { name: 'Morning peak usage', demand: 12, initial: 36 },
  refill: { name: 'Refill from low water', demand: 2, initial: 8 },
  stuck: { name: 'Pump stuck on', demand: 1, initial: 92 },
  offline: { name: 'Sensor disconnection', demand: 1.5 },
};
export const SIM_ID = 'hostel-sim-01';
export const PUMP_LPM = 40;
export const DAY = 86400000;
export function requireValue(test, message, status = 400) {
  if (!test) throw Object.assign(new Error(message), { status });
}
export function settingsWith(old, patch) {
  requireValue(
    patch && typeof patch === 'object' && !Array.isArray(patch) && Object.keys(patch).length,
    'Supply settings to update.',
  );
  for (const [key, value] of Object.entries(patch)) {
    requireValue(
      Object.hasOwn(DEFAULTS, key) && Number.isFinite(value),
      'Settings must use recognized names and finite numbers.',
    );
  }
  const s = { ...old, ...patch };
  requireValue(
    s.capacity >= 10 && s.capacity <= 1000000,
    'Capacity must be 10 to 1,000,000 liters.',
  );
  requireValue(
    0 <= s.critical && s.critical < s.start && s.start < s.stop && s.stop < s.high && s.high <= 100,
    'Thresholds must follow critical < start < stop < high, all within 0–100%.',
  );
  requireValue(
    s.stop - s.start >= 1,
    'Keep at least one percentage point between automatic start and stop.',
  );
  requireValue(
    s.fullCm >= 2 && s.fullCm < s.emptyCm && s.emptyCm <= 1000,
    'Full distance must be at least 2 cm and less than empty distance (maximum 1000 cm).',
  );
  requireValue(
    Number.isInteger(s.staleSeconds) && s.staleSeconds >= 3 && s.staleSeconds <= 120,
    'Offline delay must be 3–120 whole seconds.',
  );
  return s;
}
export function decide(pct, s, previous, mode, stale = false) {
  if (stale || pct >= s.high) return false;
  if (mode === 'manual') return previous;
  if (pct <= s.start) return true;
  if (pct >= s.stop) return false;
  return previous;
}
export function levelStatus(pct, s) {
  if (pct == null) return 'Awaiting reading';
  if (pct >= s.high) return 'Overflow risk';
  if (pct <= s.critical) return 'Critically low';
  if (pct <= s.start) return 'Low water';
  if (pct >= s.stop) return 'Nearly full';
  return 'Normal level';
}
export function decodeReading(body, deviceId, settings) {
  requireValue(
    body && typeof body === 'object' && body.deviceId === deviceId,
    'Unknown device ID.',
  );
  requireValue(
    typeof body.timestamp === 'string' &&
      /^\d{4}-\d{2}-\d{2}T.*Z$/.test(body.timestamp) &&
      Number.isFinite(Date.parse(body.timestamp)),
    'Use a UTC ISO timestamp.',
  );
  const normalized = new Date(body.timestamp).toISOString();
  const input = body.timestamp.replace(
    /(?:\.(\d{1,3}))?Z$/,
    (_, ms = '') => '.' + ms.padEnd(3, '0') + 'Z',
  );
  requireValue(
    input === normalized,
    'Use a valid UTC date and time with at most millisecond precision.',
  );
  requireValue(
    typeof body.pumpRunning === 'boolean' || body.pumpRunning === null,
    'pumpRunning must be true, false or null (unknown).',
  );
  const hasLevel = Object.hasOwn(body, 'levelPct'),
    hasDistance = Object.hasOwn(body, 'distanceCm');
  requireValue(hasLevel !== hasDistance, 'Supply exactly one of levelPct or distanceCm.');
  let pct = body.levelPct;
  if (hasDistance) {
    const cm = body.distanceCm;
    requireValue(
      Number.isFinite(cm) && cm >= 2 && cm <= settings.emptyCm + 10,
      'Distance outside the accepted sensor envelope.',
    );
    pct = Math.min(
      100,
      Math.max(0, ((settings.emptyCm - cm) * 100) / (settings.emptyCm - settings.fullCm)),
    );
  }
  requireValue(
    Number.isFinite(pct) && pct >= 0 && pct <= 100,
    'Level must be a number between 0 and 100.',
  );
  return { pct, at: Date.parse(body.timestamp), actual: body.pumpRunning };
}
// Split integration at switching thresholds. The controller sees the exact boundary even at 60×.
export function advance(model, s, elapsedMs, observe) {
  let left = elapsedMs;
  while (left > 0.00001) {
    let dt = left;
    const rate = ((model.actual ? PUMP_LPM : 0) - SCENARIOS[model.scenario].demand) / 60000;
    const limit = model.mode === 'auto' ? s.stop : s.high;
    const boundary =
      model.command && rate > 0
        ? limit
        : !model.command && model.mode === 'auto' && rate < 0
          ? s.start
          : null;
    let hit = false;
    if (boundary !== null) {
      const until = ((s.capacity * boundary) / 100 - model.volume) / rate;
      if (until > 0.000001 && until <= dt) {
        dt = until;
        hit = true;
      }
    }
    const next = model.volume + rate * dt;
    model.spilled += Math.max(0, next - s.capacity);
    model.volume = hit ? (s.capacity * boundary) / 100 : Math.max(0, Math.min(s.capacity, next));
    model.clock += dt;
    left -= dt;
    model.command = decide(
      hit ? boundary : (100 * model.volume) / s.capacity,
      s,
      model.command,
      model.mode,
    );
    model.actual = model.scenario === 'stuck' || model.command;
    observe(model);
  }
}
