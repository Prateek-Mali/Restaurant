import { useLayoutEffect, useRef, useState } from 'react';

// Smooth layered area chart ("wave"): striped columns behind, soft waves, and on hover a
// red dot with a speech-bubble showing every series for that point. Plain SVG, no library.
// labels: ['1 Dec', ...]; series: [{ name, colour, values: [n, ...] }]; format: n => text
export function WaveChart({ labels, series, format = String, height = 230 }) {
  const box = useRef(null);
  const [w, setW] = useState(600);
  const [hover, setHover] = useState(null);
  useLayoutEffect(() => {
    const el = box.current;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 600));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = labels.length;
  if (!n) return null;
  const pad = { t: 54, b: 30 };
  const H = height;
  const max = Math.max(1, ...series.flatMap((s) => s.values)) * 1.08;
  const x = (i) => (n === 1 ? w / 2 : (i * w) / (n - 1));
  const y = (v) => pad.t + (1 - Math.max(0, v) / max) * (H - pad.t - pad.b);
  const base = H - pad.b;
  // Smooth curve: each step is a cubic with flat handles at the midpoint, so it never overshoots.
  const curve = (vals) =>
    vals.reduce((d, v, i) => {
      if (i === 0) return `M${x(0)},${y(v)}`;
      const mx = (x(i - 1) + x(i)) / 2;
      return `${d} C${mx},${y(vals[i - 1])} ${mx},${y(v)} ${x(i)},${y(v)}`;
    }, '');
  const area = (vals) => (n === 1 ? `M0,${y(vals[0])} H${w} V${base} H0 Z` : `${curve(vals)} L${w},${base} L0,${base} Z`);
  // Biggest series at the back, so smaller ones stay visible in front.
  const layers = [...series].sort((a, b) => Math.max(...b.values) - Math.max(...a.values));
  const front = layers[0];
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 70))));
  const band = w / Math.max(1, Math.ceil(n / every));

  function move(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const i = n === 1 ? 0 : Math.round(((e.clientX - r.left) / w) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  }

  const hx = hover === null ? 0 : x(hover);
  const hy = hover === null ? 0 : y(front.values[hover]);
  const tipW = 168;
  const tipLeft = Math.min(Math.max(hx - tipW / 2, 0), w - tipW);

  return (
    <div ref={box} style={{ position: 'relative' }}>
      <svg width={w} height={H} role="img" aria-label={`${series.map((s) => s.name).join(' and ')} by day`} onPointerMove={move} onPointerLeave={() => setHover(null)} style={{ display: 'block', touchAction: 'pan-y', borderRadius: 10, background: '#F4F4F4' }}>
        {Array.from({ length: Math.ceil(n / every) }, (_, k) => k % 2 === 0 && <rect key={k} x={k * band} y={0} width={band / 2} height={base} fill="#ECECEE" />)}
        {layers.map((s, k) => (
          <path key={s.name} d={area(s.values)} fill={s.colour} fillOpacity={k === 0 ? 0.85 : 0.95} />
        ))}
        {Array.from({ length: Math.ceil(n / every) }, (_, k) => (
          <g key={k}>
            <rect x={k * band} y={base} width={band} height={pad.b} fill={k % 2 ? '#F4F4F4' : '#E6E6E6'} />
            <text x={k * band + 10} y={H - 10} fontSize="12" fill="#6B7280">{labels[k * every]}</text>
          </g>
        ))}
        {hover !== null && (
          <>
            <line x1={hx} x2={hx} y1={hy} y2={base} stroke="#FFFFFF" strokeOpacity="0.7" strokeDasharray="3 3" />
            <circle cx={hx} cy={hy} r="7" fill="#C0392B" stroke="#FFFFFF" strokeWidth="2" />
          </>
        )}
      </svg>
      {hover !== null && (
        <div style={{ position: 'absolute', left: tipLeft, top: Math.max(0, hy - 14), transform: 'translateY(-100%)', width: tipW, boxSizing: 'border-box', background: front.colour, color: '#FFFFFF', borderRadius: 14, padding: '8px 11px', fontSize: 'var(--fs-13, 13px)', pointerEvents: 'none', boxShadow: '0 6px 16px rgba(0,0,0,0.15)' }}>
          <div style={{ fontWeight: 700, marginBottom: 2 }}>{labels[hover]}</div>
          {series.map((s) => (
            <div key={s.name} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
              <b>{format(s.values[hover])}</b>
            </div>
          ))}
          <span style={{ position: 'absolute', left: Math.min(Math.max(hx - tipLeft - 7, 10), tipW - 24), bottom: -7, width: 14, height: 14, background: front.colour, transform: 'rotate(45deg)' }} />
        </div>
      )}
      {series.length > 1 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 8, fontSize: 'var(--fs-13, 13px)', color: 'var(--text, #1F2937)' }}>
          {series.map((s) => (
            <span key={s.name} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: s.colour }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// Small two-button switch for choosing a chart style; the choice is kept in localStorage.
export function ChartStyle({ value, options, onChange }) {
  return (
    <div style={{ display: 'inline-flex', background: 'var(--soft, #F3F4F6)', borderRadius: 10, padding: 3, gap: 2 }}>
      {options.map(([key, label]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} style={{ font: 'inherit', fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 600, border: 0, borderRadius: 8, padding: '5px 12px', cursor: 'pointer', background: value === key ? '#FFFFFF' : 'transparent', color: 'var(--text, #1F2937)', boxShadow: value === key ? '0 1px 2px rgba(0,0,0,0.1)' : 'none' }}>
          {label}
        </button>
      ))}
    </div>
  );
}

export const useChartStyle = (key, fallback) => {
  const [v, setV] = useState(() => localStorage.getItem(key) || fallback);
  return [v, (next) => { localStorage.setItem(key, next); setV(next); }];
};
