import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { Play, Square } from 'lucide-react';
export const num = (v, digits = 0) =>
  v == null ? '—' : Number(v).toLocaleString(undefined, { maximumFractionDigits: digits });
export const time = (v, seconds = false) =>
  v == null
    ? '—'
    : new Date(v).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        ...(seconds ? { second: '2-digit' } : {}),
        hour12: false,
      });
export const stamp = (v) =>
  v == null
    ? '—'
    : new Date(v).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
export function Tank({ pct, stale }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const top = 48,
    bottom = 208,
    water = bottom - ((pct ?? 0) * (bottom - top)) / 100;
  return (
    <svg
      className={'tankArt' + (stale ? ' mutedTank' : '')}
      viewBox="0 0 340 250"
      role="img"
      aria-label={
        pct == null ? 'Tank awaiting reading' : 'Tank filled to ' + num(pct, 1) + ' percent'
      }
    >
      <defs>
        <pattern id={id + 'grid'} width="13" height="13" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".9" fill="#9fbcb2" opacity=".58" />
        </pattern>
        <clipPath id={id + 'clip'}>
          <rect x="75" y={top} width="164" height={bottom - top} rx="16" />
        </clipPath>
        <linearGradient id={id + 'liquid'} x2="0" y2="1">
          <stop stopColor="#48bca6" />
          <stop offset="1" stopColor="#0d8579" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="330" height="240" fill={'url(#' + id + 'grid)'} />
      <g strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M62 20h31q8 0 8 8v17 M235 186h17v39h30"
          stroke="#54766d"
          strokeWidth="8"
          fill="none"
        />
        <path
          d="M62 20h31q8 0 8 8v17 M235 186h17v39h30"
          stroke="#c5d9cd"
          strokeWidth="4"
          fill="none"
        />
        <path d="M76 215h165 M94 209v8 M221 209v8" stroke="#53756b" strokeWidth="4" />
        <rect
          x="69"
          y="42"
          width="176"
          height="172"
          rx="21"
          fill="#bed4c9"
          stroke="#53776c"
          strokeWidth="2"
        />
        <rect x="75" y={top} width="164" height="160" rx="16" fill="#eaf3ed" stroke="#8eafa3" />
        <g clipPath={'url(#' + id + 'clip)'}>
          {pct !== null && (
            <g
              style={{
                transform: 'translateY(' + water + 'px)',
                transition: 'transform 850ms linear',
              }}
            >
              <rect y="0" x="73" width="168" height="170" fill={'url(#' + id + 'liquid)'} />
              <path
                className="wave"
                d="M40 0q13 -3 26 0t26 0t26 0t26 0t26 0t26 0t26 0t26 0t26 0v5H40Z"
                fill="#83d9c8"
              />
            </g>
          )}
          <path d="M85 50v160" stroke="white" opacity=".32" strokeWidth="4" />
        </g>
        <path
          d="M120 42v-8h72v8 M131 30h51v5h-51z"
          stroke="#56796c"
          strokeWidth="2"
          fill="#aecbbd"
        />
        <g fill="none" stroke="#7a978b" strokeWidth="1">
          {[0, 25, 50, 75, 100].map((n) => (
            <path key={n} d={'M250 ' + (bottom - n * 1.6) + 'h9'} />
          ))}
        </g>
        <g fill="#4c6b61" fontFamily="monospace" fontSize="10">
          {[0, 25, 50, 75, 100].map((n) => (
            <text key={n} x="265" y={bottom - n * 1.6 + 4}>
              {n}%
            </text>
          ))}
        </g>
        <circle cx="252" cy="196" r="5" fill="#e2eee6" stroke="#527468" />
        <path d="M245 190l13 12" stroke="#517a6d" strokeWidth="3" />
      </g>
    </svg>
  );
}
export function HistoryChart({ history, hours, setHours }) {
  const [hover, setHover] = useState(null);
  const host = useRef(null),
    [width, setWidth] = useState(780);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(220, Math.floor(entry.contentRect.width))),
    );
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  const left = 38,
    right = width - 12,
    plotWidth = right - left;
  const r = history?.readings ?? [],
    events = history?.events.filter((e) => e.kind === 'reported') ?? [];
  const from = history?.from ?? 0,
    end = history?.end ?? 1;
  const x = (t) => left + ((t - from) / (end - from || 1)) * plotWidth,
    y = (p) => 137 - p * 1.13;
  const groups = [];
  for (const v of r) {
    if (!groups.length || groups.at(-1).at(-1).segment !== v.segment) groups.push([]);
    groups.at(-1).push(v);
  }
  const nearest =
    hover !== null && r.length
      ? r.reduce((a, b) => (Math.abs(x(b.at) - hover) < Math.abs(x(a.at) - hover) ? b : a), r[0])
      : null;
  return (
    <article ref={host} className="card history">
      <div className="cardHead">
        <div>
          <h2>Water level history</h2>
          <p>{hours}-hour level and pump activity</p>
        </div>
        <div className="segmented" aria-label="History window">
          {[1, 6, 24].map((h) => (
            <button
              key={h}
              aria-pressed={h === hours}
              className={h === hours ? 'selected' : ''}
              onClick={() => {
                setHover(null);
                setHours(h);
              }}
            >
              {h}h
            </button>
          ))}
        </div>
      </div>
      {r.length ? (
        <svg
          className="chart"
          viewBox={'0 0 ' + width + ' 165'}
          role="img"
          aria-label={'Water level over ' + hours + ' hours with ' + events.length + ' pump events'}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setHover(null); }}
          onPointerMove={(e) => {
            const svg = e.currentTarget,
              pt = svg.createSVGPoint();
            pt.x = e.clientX;
            pt.y = e.clientY;
            setHover(pt.matrixTransform(svg.getScreenCTM().inverse()).x);
          }}
        >
          <defs>
            <linearGradient id="area" x2="0" y2="1">
              <stop offset="0" stopColor="#76cdb8" stopOpacity=".35" />
              <stop offset="1" stopColor="#76cdb8" stopOpacity=".03" />
            </linearGradient>
          </defs>
          {[0, 25, 50, 75, 100].map((v) => (
            <g key={v}>
              <line
                x1={left}
                x2={right}
                y1={y(v)}
                y2={y(v)}
                stroke="#dfe6e1"
                strokeDasharray="3 4"
              />
              <text x="29" y={y(v) + 3} textAnchor="end">
                {v}%
              </text>
            </g>
          ))}
          {groups.map((g, i) => {
            const points = g.map((p) => x(p.at) + ',' + y(p.pct)).join(' ');
            return (
              <g key={i}>
                <polygon
                  points={x(g[0].at) + ',137 ' + points + ' ' + x(g.at(-1).at) + ',137'}
                  fill="url(#area)"
                />
                <polyline points={points} stroke="#228974" strokeWidth="2.5" fill="none" />
                {g.length === 1 && <circle cx={x(g[0].at)} cy={y(g[0].pct)} r="3" fill="#228974" />}
              </g>
            );
          })}
          {events
            .filter((e) => e.pct != null)
            .map((e, i) => (
              <g key={i} transform={'translate(' + x(e.at) + ' ' + y(e.pct) + ')'}>
                <title>
                  {e.running ? 'Pump started' : 'Pump stopped'} · {stamp(e.at)}
                </title>
                {e.running ? (
                  <path d="M-4 3L0 -4L4 3Z" fill="#126456" stroke="white" />
                ) : (
                  <rect x="-3.4" y="-3.4" width="6.8" height="6.8" fill="#d29146" stroke="white" />
                )}
              </g>
            ))}
          {[0, 1, 2, 3, 4].map((i) => (
            <text
              key={i}
              x={left + (plotWidth * i) / 4}
              y="158"
              textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}
            >
              {time(from + ((end - from) * i) / 4)}
            </text>
          ))}
          {nearest && (
            <g>
              <line
                x1={x(nearest.at)}
                x2={x(nearest.at)}
                y1="18"
                y2="137"
                stroke="#73877e"
                strokeDasharray="2 3"
              />
              <circle cx={x(nearest.at)} cy={y(nearest.pct)} r="4" fill="#106453" stroke="white" />
            </g>
          )}
        </svg>
      ) : (
        <div className="emptyChart">Waiting for readings from this source.</div>
      )}
      {r.length > 0 && (
        <details className="sampleList">
          <summary>View measured readings ({r.length})</summary>
          <div className="sampleRows" tabIndex={0} aria-label="Water level readings">
            <table>
              <thead><tr><th scope="col">Measurement time</th><th scope="col">Tank level</th></tr></thead>
              <tbody>{r.map((v, i) => <tr key={v.at + '-' + i}><td>{stamp(v.at)}</td><td>{num(v.pct, 1)}%</td></tr>)}</tbody>
            </table>
          </div>
        </details>
      )}
      <div className="legend">
        <span>
          <i className="lineKey" />
          Water level
        </span>
        <span>
          <Play size="10" fill="currentColor" />
          Pump started
        </span>
        <span>
          <Square size="9" fill="#cd8c47" color="#cd8c47" />
          Pump stopped
        </span>
        {nearest && (
          <b>
            {time(nearest.at)} · {num(nearest.pct, 1)}%
          </b>
        )}
      </div>
    </article>
  );
}
