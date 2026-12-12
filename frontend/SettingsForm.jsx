import React, { useState } from 'react';
import { settingsWith } from '../backend/model.js';

const fields = {
  capacity: 'Tank capacity (L)',
  critical: 'Critical low (%)',
  start: 'Auto start (%)',
  stop: 'Auto stop (%)',
  high: 'High cutoff (%)',
  staleSeconds: 'Offline delay (s)',
  emptyCm: 'Empty distance (cm)',
  fullCm: 'Full distance (cm)',
};
export function SettingsForm({ initial, act }) {
  const [v, setV] = useState(initial);
  const values = Object.fromEntries(Object.entries(v).map(([key, raw]) => [key, raw === '' ? NaN : Number(raw)]));
  const dirty = Object.keys(initial).some((key) => values[key] !== initial[key]);
  let error = '';
  try {
    settingsWith(initial, values);
  } catch (e) {
    error = e.message;
  }
  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        if (dirty && !error) act('settings', values);
      }}
    >
      <div className="cardHead">
        <div>
          <h2>Tank settings</h2>
          <p>Geometry, control thresholds and sensor calibration</p>
        </div>
      </div>
      <div className="fieldGrid">
        {Object.keys(fields).map((k) => (
          <label key={k}>
            {fields[k]}
            <input
              required
              type="number"
              step={k === 'staleSeconds' ? '1' : 'any'}
              value={v[k]}
              onChange={(e) => setV({ ...v, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      {dirty && error && <p className="error" role="status">{error}</p>}
      <div className="buttons">
        <button className="primary" disabled={!dirty || Boolean(error)}>Save settings</button>
        <button type="button" className="secondary" disabled={!dirty} onClick={() => setV(initial)}>
          Discard edits
        </button>
      </div>
    </form>
  );
}
