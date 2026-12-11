import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Clock3,
  Cpu,
  Droplet,
  FlaskConical,
  Gauge,
  Layers3,
  LayoutDashboard,
  LockKeyhole,
  LogIn,
  LogOut,
  Minus,
  Radio,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-500.css';
import '@fontsource/dm-sans/latin-600.css';
import '@fontsource/dm-sans/latin-700.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import { Tank, HistoryChart, num, time, stamp } from './visuals.jsx';
import './style.css';

const SOURCES = { sim: 'Simulator', esp: 'ESP32' };
const SCENES = {
  normal: 'Normal operation',
  peak: 'Morning peak usage',
  refill: 'Refill from low water',
  stuck: 'Pump stuck on',
  offline: 'Sensor disconnection',
};
const pages = [
  ['overview', 'Overview', LayoutDashboard],
  ['alerts', 'Alert log', Bell],
  ['controls', 'Control room', SlidersHorizontal],
  ['guide', 'System guide', BookOpen],
];
const details = {
  normal: 'Restore the tank to 68% with everyday demand.',
  peak: 'Start at 36% with demand of 12 L/min.',
  refill: 'Start critically low at 8% and refill.',
  stuck: 'Start at 92% with a pump that ignores Stop.',
  offline: 'Interrupt readings and trigger the offline interlock.',
};
async function api(path, data, signal) {
  const res = await fetch('/api/' + path, {
    signal,
    ...(data === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }),
  });
  const body = await res.json();
  if (!res.ok) throw Object.assign(new Error(body.error), { status: res.status });
  return body;
}
function Badge({ children, tone = 'green' }) {
  return (
    <span className={'badge ' + tone}>
      <i />
      {children}
    </span>
  );
}
function Brand() {
  return (
    <div className="brand">
      <div className="brandMark">
        <Droplet size={25} strokeWidth={2} />
        <i />
      </div>
      <div>
        Tank Monitor<small>Hostel operations</small>
      </div>
    </div>
  );
}
function Login({ close, success }) {
  const dialog = useRef(),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setBusy(true);
          try {
            await api('login', Object.fromEntries(f));
            success();
          } catch (x) {
            setErr(x.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="cardHead">
          <div className="iconBox">
            <LockKeyhole size={20} />
          </div>
          <button type="button" aria-label="Close sign in" className="iconBtn" onClick={close}>
            <X />
          </button>
        </div>
        <h2>Warden sign in</h2>
        <p>Access tank controls, settings and alert acknowledgement.</p>
        <label>
          Username
          <input name="username" autoComplete="username" defaultValue="warden" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoFocus
            autoComplete="current-password"
            required
          />
        </label>
        {err && (
          <p role="alert" className="error">
            {err}
          </p>
        )}
        <button disabled={busy} className="primary">
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </dialog>
  );
}
function TankCard({ s }) {
  const warn =
    s.stale || (s.pct !== null && (s.pct <= s.settings.start || s.pct >= s.settings.high));
  const Trend =
    s.trend === 'Rising' ? ArrowUpRight : s.trend === 'Falling' ? ArrowDownRight : Minus;
  return (
    <article className="card mainTank">
      <div className="cardHead">
        <div className="headingIcon">
          <span className="iconBox">
            <Waves size={20} />
          </span>
          <div>
            <h2>Water storage</h2>
            <p>Main hostel tank</p>
          </div>
        </div>
        <Badge tone={warn ? 'amber' : 'green'}>{s.stale ? 'Sensor offline' : s.status}</Badge>
      </div>
      <div className="tankStage">
        <div className="tankNumbers">
          <span className="kicker">{s.stale ? 'Last known level' : 'Current level'}</span>
          <div className="bigNumber">
            {num(s.pct)}
            <em>%</em>
          </div>
          <div className="liters">
            {num(s.liters)} <span>L available</span>
          </div>
          <div className="trend">
            <Trend size={15} />
            {s.stale ? 'Last trend: ' : ''}
            {s.trend}
          </div>
        </div>
        <Tank pct={s.pct} stale={s.stale} />
      </div>
      <div className="tankFooter">
        <div>
          <small>Tank capacity</small>
          <strong>{num(s.settings.capacity)} L</strong>
        </div>
        <div>
          <small>Auto start</small>
          <strong>≤ {num(s.settings.start, 1)}%</strong>
        </div>
        <div>
          <small>Auto stop</small>
          <strong>≥ {num(s.settings.stop, 1)}%</strong>
        </div>
      </div>
    </article>
  );
}
function SystemStatus({ s }) {
  const unknown = s.actual === null || (s.source === 'esp' && s.stale);
  return (
    <article className="card statusCard">
      <div className="cardHead">
        <div className="headingIcon">
          <span className="iconBox">
            <Activity size={19} />
          </span>
          <h2>System status</h2>
        </div>
      </div>
      <div className="statusRow">
        <span>
          <Zap />
          Pump feedback
        </span>
        <b className={s.actual && !unknown ? 'tealText' : ''}>
          {unknown ? 'Unknown' : s.actual ? 'Running' : 'Stopped'}
        </b>
      </div>
      <div className="statusRow">
        <span>
          <Settings2 />
          Control mode
        </span>
        <b>{{ auto: 'Automatic', manual: 'Manual', monitor: 'Monitor only' }[s.mode]}</b>
      </div>
      <div className="statusRow">
        <span>
          <Radio />
          Sensor
        </span>
        <b className={s.stale ? 'warnText' : 'tealText'}>{s.stale ? 'Offline' : 'Online'}</b>
      </div>
      <div className="statusRow">
        <span>
          <Clock3 />
          Last reading
        </span>
        <b className="mono" title={stamp(s.lastReading)}>
          {time(s.lastReading, true)}
        </b>
      </div>
    </article>
  );
}
function ActiveAlerts({ s, show }) {
  const a = s.alerts[0];
  return (
    <article className={'card alertsCard ' + (a ? 'hasAlert' : '')}>
      <div className="cardHead">
        <div className="headingIcon">
          <span className="iconBox">
            <Bell size={18} />
          </span>
          <h2>Active alerts</h2>
        </div>
        <span className="count">{s.alerts.length}</span>
      </div>
      <div className="alertBody">
        {a ? <CircleAlert size={20} /> : <CheckCircle2 size={20} />}
        <div>
          <strong>{a ? a.title : 'All clear'}</strong>
          <p>{a ? a.advice : 'No action required.'}</p>
        </div>
      </div>
      <button className="textBtn" onClick={show}>
        View alert log <ArrowRight size={14} />
      </button>
    </article>
  );
}
function AlertsPage({ s, h, warden, act }) {
  const [filter, setFilter] = useState('All');
  const list = (h?.alerts ?? []).filter(
    (a) => filter === 'All' || (filter === 'Active' ? a.closed === null : a.closed !== null),
  );
  return (
    <>
      <article className="card">
        <div className="cardHead">
          <h2>Active alerts</h2>
          <span className="count">{s.alerts.length}</span>
        </div>
        {!s.alerts.length ? (
          <div className="positive">
            <ShieldCheck /> All clear. No action required.
          </div>
        ) : (
          s.alerts.map((a) => (
            <div className="alertEntry" key={a.id}>
              <CircleAlert />
              <div>
                <strong>{a.title}</strong>
                <p>{a.advice}</p>
                <small>Opened {stamp(a.opened)}</small>
              </div>
              {a.acknowledged ? (
                <Badge>Acknowledged</Badge>
              ) : (
                warden && (
                  <button className="secondary" onClick={() => act('ack', { id: a.id })}>
                    Acknowledge
                  </button>
                )
              )}
            </div>
          ))
        )}
      </article>
      <article className="card">
        <div className="cardHead">
          <div>
            <h2>Alert history</h2>
            <p>Latest 100 records for {SOURCES[s.source]}</p>
          </div>
          <select
            aria-label="Filter alerts"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            {['All', 'Active', 'Resolved'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
        {list.length ? (
          <div className="scrollTable">
            <table>
              <thead>
                <tr>
                  <th>Alert</th>
                  <th>Opened</th>
                  <th>Acknowledged</th>
                  <th>Resolved</th>
                </tr>
              </thead>
              <tbody>
                {list.map((a) => (
                  <tr key={a.id}>
                    <td>{a.title}</td>
                    <td>{stamp(a.opened)}</td>
                    <td>{stamp(a.acknowledged)}</td>
                    <td>{a.closed ? stamp(a.closed) : 'Active'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty">No matching alerts.</p>
        )}
      </article>
    </>
  );
}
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
function SettingsForm({ initial, act }) {
  const [v, setV] = useState(initial);
  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        act('settings', Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Number(x)])));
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
      <button className="primary">Save settings</button>
    </form>
  );
}
function Controls({ s, warden, act, login }) {
  if (!warden)
    return (
      <article className="card access">
        <span className="iconBox">
          <LockKeyhole />
        </span>
        <h2>Warden access</h2>
        <p>Sign in to run a scenario, operate the simulated pump or change tank settings.</p>
        <button className="primary" onClick={login}>
          Warden sign in
        </button>
      </article>
    );
  return (
    <>
      {s.source === 'sim' ? (
        <>
          <article className="card">
            <div className="cardHead">
              <div>
                <h2>Demo scenarios</h2>
                <p>Choose a starting condition for the simulator.</p>
              </div>
              <label className="speed">
                Speed
                <select
                  aria-label="Simulation speed"
                  value={s.speed}
                  onChange={(e) => act('speed', { speed: +e.target.value })}
                >
                  {[1, 10, 30, 60].map((v) => (
                    <option value={v} key={v}>
                      {v}×
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="sceneGrid">
              {Object.entries(SCENES).map(([k, v]) => (
                <button
                  key={k}
                  className={'scene ' + (s.scenario === k ? 'isScene' : '')}
                  onClick={() => act('scenario', { scenario: k })}
                >
                  <span>
                    {v}
                    {s.scenario === k ? <Check size={15} /> : <ArrowRight size={14} />}
                  </span>
                  <small>{details[k]}</small>
                </button>
              ))}
            </div>
          </article>
          <article className="card">
            <div className="cardHead">
              <div>
                <h2>Pump controls</h2>
                <p>Reported feedback and controller request</p>
              </div>
              <select
                aria-label="Pump mode"
                value={s.mode}
                onChange={(e) => act('mode', { mode: e.target.value })}
              >
                <option value="auto">Automatic</option>
                <option value="manual">Manual</option>
              </select>
            </div>
            <div className="controlStats">
              <div>
                <small>Water level</small>
                <strong>{num(s.pct, 1)}%</strong>
              </div>
              <div>
                <small>Command</small>
                <strong>{s.command ? 'Run' : 'Stop'}</strong>
              </div>
              <div>
                <small>Feedback</small>
                <strong>{s.actual ? 'Running' : 'Stopped'}</strong>
              </div>
              <div>
                <small>Total spilled</small>
                <strong>{num(s.spilled, 1)} L</strong>
              </div>
            </div>
            {s.mode === 'manual' && (
              <div className="buttons">
                <button
                  className="primary"
                  disabled={s.stale || s.pct >= s.settings.high || s.command}
                  onClick={() => act('pump', { running: true })}
                >
                  Start pump
                </button>
                <button
                  className="secondary"
                  disabled={!s.command}
                  onClick={() => act('pump', { running: false })}
                >
                  Stop pump
                </button>
              </div>
            )}
            {s.alerts.length > 0 && (
              <p className="warning">{s.alerts.map((a) => a.title).join(' · ')}</p>
            )}
          </article>
        </>
      ) : (
        <div className="notice">
          <Cpu size={18} /> ESP32 monitoring is read-only. Physical pump actuation is disabled.
        </div>
      )}
      <SettingsForm key={s.source + JSON.stringify(s.settings)} initial={s.settings} act={act} />
    </>
  );
}
function Guide() {
  const [id, setId] = useState('architecture');
  const titles = {
    architecture: 'System architecture',
    hardware: 'Hardware blocks',
    circuit: 'Bench circuit',
    control: 'Pump logic',
  };
  return (
    <article className="card">
      <div className="cardHead">
        <div>
          <h2>Engineering diagrams</h2>
          <p>Design reference for the simulator and ESP32 integration</p>
        </div>
        <a
          className="secondary"
          href="/guide/engineering-guide.pdf"
          target="_blank"
          rel="noreferrer"
        >
          Open PDF ↗
        </a>
      </div>
      <div className="diagramTabs">
        {Object.entries(titles).map(([k, v]) => (
          <button className={id === k ? 'selected' : ''} onClick={() => setId(k)} key={k}>
            {v}
          </button>
        ))}
      </div>
      <a
        className="diagramFrame"
        href={'/diagrams/' + id + '.svg'}
        target="_blank"
        rel="noreferrer"
      >
        <img src={'/diagrams/' + id + '.svg'} alt={titles[id] + ' diagram. Open for full size.'} />
      </a>
    </article>
  );
}
function App() {
  const [page, setPage] = useState('overview'),
    [source, setSource] = useState('sim'),
    [s, setState] = useState(null),
    [h, setHistory] = useState(null),
    [hours, setHours] = useState(24),
    [rev, refresh] = useState(0),
    [online, setOnline] = useState(true);
  const [warden, setWarden] = useState(false),
    [login, setLogin] = useState(false),
    [message, setMessage] = useState(null);
  useEffect(() => {
    api('session')
      .then((v) => setWarden(v.warden))
      .catch(() => {});
  }, []);
  useEffect(() => {
    let live = true;
    const controller = new AbortController();
    api(source + '/state', undefined, controller.signal)
      .then((v) => {
        if (live) setState((prev) => (prev?.source === source && prev.clock > v.clock ? prev : v));
      })
      .catch(() => {
        if (live) setOnline(false);
      });
    const stream = new EventSource('/api/' + source + '/stream');
    stream.onmessage = (e) => {
      if (live) {
        setState(JSON.parse(e.data));
        setOnline(true);
      }
    };
    stream.onerror = () => {
      if (live) setOnline(false);
    };
    return () => {
      live = false;
      controller.abort();
      stream.close();
    };
  }, [source]);
  useEffect(() => {
    let live = true;
    const controller = new AbortController();
    const read = () =>
      api(source + '/history?hours=' + hours, undefined, controller.signal)
        .then((v) => {
          if (live) setHistory(v);
        })
        .catch(() => {});
    read();
    const timer = setInterval(read, 4000);
    return () => {
      live = false;
      controller.abort();
      clearInterval(timer);
    };
  }, [source, hours, rev]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 6000);
    return () => clearTimeout(t);
  }, [message]);
  function go(p) {
    setPage(p);
    window.scrollTo({ top: 0 });
  }
  async function act(a, data) {
    try {
      const v = await api(source + '/control/' + a, data);
      setState(v);
      refresh((n) => n + 1);
      setMessage({
        text:
          a === 'settings'
            ? 'Settings saved.'
            : a === 'ack'
              ? 'Alert acknowledged.'
              : 'Control updated.',
      });
    } catch (e) {
      if (e.status === 401) {
        setWarden(false);
        setLogin(true);
      }
      setMessage({ text: e.message, error: true });
    }
  }
  const title = {
    overview: 'Tank overview',
    alerts: 'Alert log',
    controls: 'Control room',
    guide: 'System guide',
  }[page];
  const sourceState = s?.source === source ? s : null;
  return (
    <div className="shell">
      <aside>
        <Brand />
        <div className="navLabel">Workspace</div>
        <nav>
          {pages.map(([id, label, Icon]) => (
            <button
              key={id}
              className={page === id ? 'navActive' : ''}
              aria-current={page === id ? 'page' : undefined}
              onClick={() => go(id)}
            >
              <Icon size={18} />
              {label}
              {id === 'alerts' && sourceState?.alerts.length > 0 && <em>{s.alerts.length}</em>}
            </button>
          ))}
        </nav>
        <div className="sideFoot">
          <div className="roleAvatar">{warden ? 'W' : 'S'}</div>
          <div>
            <strong>{warden ? 'Warden' : 'Student view'}</strong>
            <small>{warden ? 'Control access' : 'Read-only access'}</small>
          </div>
        </div>
      </aside>
      <main>
        <header>
          <div className="crumb">
            <Layers3 size={16} /> Workspace <span>/</span>{' '}
            <b>{pages.find((p) => p[0] === page)[1]}</b>
          </div>
          <button
            className="loginBtn"
            onClick={async () => {
              if (warden) {
                try {
                  await api('logout', {});
                  setWarden(false);
                } catch (e) {
                  setMessage({ text: e.message, error: true });
                }
              } else setLogin(true);
            }}
          >
            {warden ? <LogOut size={16} /> : <LogIn size={16} />}{' '}
            {warden ? 'Sign out' : 'Warden sign in'}
          </button>
        </header>
        <div className="content">
          <div className="pageHead">
            <div>
              <div className="eyebrow">
                <span />
                Hostel water system
              </div>
              <h1>{title}</h1>
              <p>
                {
                  {
                    overview: 'Water availability, pump activity and tank alerts.',
                    alerts: 'Review current warnings and past incidents.',
                    controls: 'Manage the simulator and tank configuration.',
                    guide: 'System design, circuit reference and operating logic.',
                  }[page]
                }
              </p>
            </div>
            {page !== 'guide' && (
              <label className="sourcePicker">
                {source === 'sim' ? <FlaskConical size={16} /> : <Cpu size={16} />}
                <select
                  aria-label="Data source"
                  value={source}
                  onChange={(e) => {
                    setState(null);
                    setHistory(null);
                    setMessage(null);
                    setSource(e.target.value);
                  }}
                >
                  <option value="sim">Simulator</option>
                  <option value="esp">ESP32</option>
                </select>
                <ChevronDown size={14} />
              </label>
            )}
          </div>
          {!online && page !== 'guide' && (
            <div role="alert" className="warning">
              <CircleAlert size={17} /> Dashboard disconnected. Displayed values are the last
              received snapshot.
            </div>
          )}
          {sourceState?.stale && page !== 'guide' && (
            <div role="alert" className="warning">
              <CircleAlert size={17} /> Sensor offline ·{' '}
              {s.lastReading
                ? 'Last known level at ' + stamp(s.lastReading)
                : 'Waiting for the first device reading'}
              .
            </div>
          )}
          {page === 'guide' ? (
            <Guide />
          ) : !sourceState ? (
            <div className="card">
              {online ? 'Connecting to tank…' : 'Waiting for the server to reconnect…'}
            </div>
          ) : page === 'overview' ? (
            <>
              <div className="overviewGrid">
                <TankCard s={s} />
                <div className="rightStack">
                  <SystemStatus s={s} />
                  <ActiveAlerts s={s} show={() => go('alerts')} />
                </div>
              </div>
              <HistoryChart
                history={h}
                hours={hours}
                setHours={(v) => {
                  setHistory(null);
                  setHours(v);
                  if (v === hours) refresh((n) => n + 1);
                }}
              />
              {source === 'sim' && (
                <div className="scenarioStrip">
                  <FlaskConical size={19} />
                  <div>
                    <small>Active simulation</small>
                    <strong>
                      {SCENES[s.scenario]} · {s.speed}×
                    </strong>
                  </div>
                  <div className="spillage">
                    <small>Total spilled</small>
                    <strong>{num(s.spilled, 1)} L</strong>
                  </div>
                  <button className="textBtn" onClick={() => go('controls')}>
                    Control room <ArrowRight size={15} />
                  </button>
                </div>
              )}
            </>
          ) : page === 'alerts' ? (
            <AlertsPage s={s} h={h} act={act} warden={warden} />
          ) : (
            <Controls s={s} warden={warden} act={act} login={() => setLogin(true)} />
          )}
        </div>
      </main>
      {login && (
        <Login
          close={() => setLogin(false)}
          success={() => {
            setWarden(true);
            setLogin(false);
            setMessage({ text: 'Signed in as warden.' });
          }}
        />
      )}
      {message && (
        <div className={'toast ' + (message.error ? 'errorToast' : '')} role="status">
          {message.error ? <CircleAlert size={16} /> : <Check size={16} />} {message.text}
          <button aria-label="Dismiss message" onClick={() => setMessage(null)}>
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById('root')).render(<App />);
