import { useLayoutEffect, useRef, useState } from 'react';
import { useInk } from '../../hooks/useLook';
import { InkWave } from './InkWave';

// Smooth layered area chart ("wave"): striped columns behind, soft waves, and a red dot with a
// speech bubble for the day (or hour) you point at. Plain SVG, no library.
// labels: ['1 Dec', ...]; series: [{ name, colour, values }]; format: n => text; note: i => extra line.
// clear: see-through waves with strong outlines, for comparing series laid over each other.
// grid: a ₹ scale on the left and thin lines instead of stripes, names on top.
// With sel + onSel a tap picks a point and its bubble stays (series[0] carries the dot).
// Top of a money scale: 4 even steps of 1, 2, 2.5 or 5 × a power of ten.
export function niceTop(max) {
  const p10 = 10 ** Math.floor(Math.log10(max / 4));
  return 4 * [1, 2, 2.5, 5, 10].map((m) => m * p10).find((s) => s * 4 >= max);
}
export const shortMoney = (n) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(1)}Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)}L` : n >= 1e3 ? `₹${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}k` : `₹${Math.round(n)}`);
export const WAVE = { main: '#5DB39A', dark: '#3F8F75', before: '#A9A496' };
// In Ink every graph of money earned has the same green, also the ones that are lighter in the other looks.
export const INK_WAVE = '#2E8468';
const BUBBLE = '#2C6E5A';

export function WaveChart({ labels, series, format = String, height = 230, sel = null, onSel, note, legend = true, clear = false, grid = false, title = 'Wave chart' }) {
  const ink = useInk(); // Ink has its own drawing (InkWave.jsx) and always a scale; Chilli and Classic keep theirs
  const money = format(1).includes('₹');
  if (ink) series = series.map((s) => (s.colour === WAVE.main || s.colour === WAVE.dark ? { ...s, colour: INK_WAVE } : s));
  const box = useRef(null);
  const [w, setW] = useState(280); // starts phone-narrow, so it never pushes the page wide before it is measured
  const [hover, setHover] = useState(null);
  useLayoutEffect(() => {
    const el = box.current;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 280));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = labels.length;
  const lines = 1 + series.length + (note ? 1 : 0);
  const pad = { t: onSel ? 34 + 23 * lines : 54, b: 30 }; // room on top for a bubble that stays
  const H = height;
  const base = H - pad.b;
  const top = Math.max(1, ...series.flatMap((s) => s.values));
  const max = ink && !money ? 4 * Math.ceil((top > 40 ? niceTop(top) : top) / 4) : grid || ink ? niceTop(top) : top * 1.04; // orders: whole numbers on the scale
  if (ink) pad.t = Math.max(14, (pad.t - (1 - top / max) * base) / (top / max)); // the empty part of the scale is room for the bubble too
  const left = ink ? (money ? 52 : 34) : grid ? 50 : 0; // room for the scale
  const slot = (w - left) / Math.max(1, n);
  const x = (i) => left + (i + 0.5) * slot; // middle of its own column, so labels and stripes line up
  const y = (v) => pad.t + (1 - Math.max(0, v) / max) * (base - pad.t);
  // Each step is a cubic with flat handles at the midpoint, so the wave never overshoots a value.
  const curve = (vals) =>
    vals.reduce((d, v, i) => {
      if (i === 0) return `M${left},${y(v)} L${x(0)},${y(v)}`;
      const mx = (x(i - 1) + x(i)) / 2;
      return `${d} C${mx},${y(vals[i - 1])} ${mx},${y(v)} ${x(i)},${y(v)}`;
    }, '') + ` L${w},${y(vals[vals.length - 1])}`;
  // Biggest series at the back, so smaller ones stay visible in front.
  const layers = [...series].sort((a, b) => Math.max(...b.values) - Math.max(...a.values));
  const lead = onSel ? series[0] : layers[0];
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((w - left) / 70))));
  const bands = Array.from({ length: Math.ceil(n / every) }, (_, k) => k);

  const at = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.min(n - 1, Math.max(0, Math.floor((((e.clientX - r.left) * w) / r.width - left) / slot)));
  };
  function onKeyDown(e) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    onSel(Math.min(n - 1, Math.max(0, (sel ?? 0) + step)));
  }

  const bubble = ink ? '#1B1A17' : BUBBLE;
  const i = hover ?? sel;
  const on = i !== null && i < n;
  const hx = on ? x(i) : 0;
  const hy = on ? y(lead?.values[i] ?? 0) : 0;
  const tipW = Math.min(ink ? 200 : 220, w);
  const tipLeft = Math.min(Math.max(hx - tipW / 2, 0), w - tipW);

  const names = legend && series.length > 1 && (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, justifyContent: grid ? 'flex-end' : undefined, margin: grid ? '0 0 8px' : '8px 0 0', fontSize: 'var(--fs-13, 13px)', color: 'var(--text, #1F2937)' }}>
      {series.map((s) => (
        <span key={s.name} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: grid ? 12 : 10, height: grid ? 12 : 10, borderRadius: grid ? 6 : 3, background: s.colour }} />
          {s.name}
        </span>
      ))}
    </div>
  );

  return (
    <div>
    {grid && names}
    <div ref={box} style={{ position: 'relative' }}>
      {n > 0 && (
        <svg
          width={w}
          height={H}
          role="img"
          aria-label={`${title}${on ? `. ${labels[i]}: ${series.map((s) => `${s.name} ${format(s.values[i])}`).join(', ')}` : ''}`}
          tabIndex={onSel ? 0 : undefined}
          onKeyDown={onSel ? onKeyDown : undefined}
          onPointerMove={(e) => setHover(at(e))}
          onPointerDown={(e) => setHover(at(e))}
          onPointerLeave={() => setHover(null)}
          onClick={(e) => onSel?.(at(e))}
          style={{ display: 'block', touchAction: 'pan-y', borderRadius: 10, background: ink ? '#FFFFFF' : '#F4F4F4', cursor: onSel ? 'pointer' : 'default' }}
        >
          {ink ? <InkWave {...{ layers, labels, every, max, money, left, w, H, base, x }} top={pad.t} empty={!series.some((s) => s.values.some((v) => v > 0))} dot={on && { x: hx, y: hy }} /> : <>
          {grid && [0, 0.25, 0.5, 0.75, 1].map((f) => (
            <g key={f}>
              <line x1={left} x2={w} y1={y(f * max)} y2={y(f * max)} stroke="#D9D9DC" />
              <text x={left - 8} y={y(f * max) + 4} textAnchor="end" fontSize="12" fill="#57534B">{shortMoney(f * max)}</text>
            </g>
          ))}
          {bands.map((k) => grid ? <line key={k} x1={left + k * every * slot} x2={left + k * every * slot} y1={pad.t} y2={base} stroke="#D9D9DC" /> : <rect key={k} x={k * every * slot} y={0} width={(every * slot) / 2} height={base} fill="#EAEAEC" />)}
          {layers.map((s) => <path key={s.name} d={`${curve(s.values)} V${base} H${left} Z`} fill={s.colour} fillOpacity={clear && series.length > 1 ? 0.22 : 0.88} />)}
          {/* the outlines again on top, so a wave hidden behind another can still be followed */}
          {series.length > 1 && layers.map((s) => <path key={s.name} d={curve(s.values)} fill="none" stroke={s.colour} strokeWidth={clear ? 2.5 : 2} />)}
          {bands.map((k) => grid ? (
            <text key={k} x={x(k * every)} y={H - 10} textAnchor={every > 1 ? (k ? 'middle' : 'start') : 'middle'} fontSize="12" fill="#57534B">{x(k * every) < w - 18 ? labels[k * every] : ''}</text>
          ) : (
            <g key={k}>
              <rect x={k * every * slot} y={base} width={every * slot} height={pad.b} fill={k % 2 ? '#F4F4F4' : '#E4E4E4'} />
              <text x={k * every * slot + Math.min(8, slot / 4)} y={H - 10} fontSize="12.5" fill="#57534B">{labels[k * every]}</text>
            </g>
          ))}
          {on && (
            <>
              <line x1={hx} x2={hx} y1={hy} y2={base} stroke="#FFFFFF" strokeOpacity="0.8" strokeDasharray="3 3" />
              <circle cx={hx} cy={hy} r="7" fill="#C0392B" stroke="#FFFFFF" strokeWidth="2" />
            </>
          )}
          </>}
        </svg>
      )}
      {on && (
        <div className="graph-glide" style={{ position: 'absolute', left: 0, top: 0, transform: `translate(${tipLeft}px, ${hy - 16}px) translateY(-100%)`, width: tipW, boxSizing: 'border-box', background: bubble, color: '#FFFFFF', borderRadius: 14, padding: '7px 12px', fontSize: 'var(--fs-13, 13px)', lineHeight: '22px', pointerEvents: 'none', boxShadow: '0 6px 16px rgba(0,0,0,0.15)', zIndex: 5 }}>
          <div style={{ fontWeight: 700 }}>{labels[i]}</div>
          {series.map((s) => (
            <div key={s.name} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, whiteSpace: 'nowrap' }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{ink && series.length > 1 && <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, marginRight: 6, background: s.colour, border: '1.5px solid #FFFFFF' }} />}{s.name}</span>
              <b>{format(s.values[i])}</b>
            </div>
          ))}
          {note && <div>{note(i)}</div>}
          <span className="graph-glide" style={{ position: 'absolute', left: Math.min(Math.max(hx - tipLeft - 7, 10), tipW - 24), bottom: -6, width: 14, height: 14, background: bubble, transform: 'rotate(45deg)', zIndex: -1 }} />
        </div>
      )}
    </div>
    {!grid && names}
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

// One choice for every chart in the app: 'wave' (default) or 'plain' (that screen's bars or lines).
export const useChartStyle = () => {
  const [v, setV] = useState(() => localStorage.getItem('chartStyle') || 'wave');
  return [v, (next) => { localStorage.setItem('chartStyle', next); setV(next); }];
};
