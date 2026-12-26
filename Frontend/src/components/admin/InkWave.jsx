import { useId } from 'react';
import { useSmooth } from '../../hooks/useSmooth';
import { WAVE, shortMoney } from './WaveChart';

// The Ink drawing of WaveChart: a white sheet, thin lines with a scale on the left, and clear lines with a soft fade below.
export const inkMoney = (n) => shortMoney(n).replace(/\.0(?=k|L|Cr)/, '');

// One line. It rises when it opens and glides when the numbers change. heights: 0 to 1.
function Line({ heights, colour, fade, dash, x, y, base, left, right }) {
  const id = useId().replace(/:/g, '');
  const h = useSmooth(heights);
  const n = h.length;
  // Flat handles at the midpoint, so the line never goes above or below a real value.
  const d = n === 1 ? `M${left},${y(h[0])} H${right}` : h.reduce((p, v, i) => {
    if (!i) return `M${x(0)},${y(v)}`;
    const mx = (x(i - 1) + x(i)) / 2;
    return `${p} C${mx},${y(h[i - 1])} ${mx},${y(v)} ${x(i)},${y(v)}`;
  }, '');
  const [from, to] = n === 1 ? [left, right] : [x(0), x(n - 1)];
  return (
    <>
      <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor={colour} stopOpacity={fade} />
        <stop offset="1" stopColor={colour} stopOpacity="0.02" />
      </linearGradient>
      <path d={`${d} L${to},${base} L${from},${base} Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke={colour} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash} />
    </>
  );
}

export function InkWave({ layers, labels, every, max, empty, money, left, w, H, base, x, top, dot }) {
  const y = (h) => base - h * (base - top);
  return (
    <>
      {(empty ? [0] : [0, 0.25, 0.5, 0.75, 1]).map((f) => (
        <g key={f}>
          <line x1={left} x2={w} y1={y(f)} y2={y(f)} stroke={f ? '#E9E6DF' : '#C9C4B8'} />
          <text x={left - 8} y={y(f) + 4.5} textAnchor="end" fontSize="13" fill="#57534B">{money ? inkMoney(f * max) : Math.round(f * max)}</text>
        </g>
      ))}
      {!empty && layers.map((s, k) => <Line key={s.name} heights={s.values.map((v) => Math.max(0, v) / max)} colour={s.colour} fade={s.colour === WAVE.before ? 0.06 : k ? 0.12 : 0.34} dash={s.colour === WAVE.before ? '2 6' : undefined} {...{ x, y, base, left }} right={w} />)}
      {labels.map((t, i) => i % every === 0 && x(i) < w - 20 && <text key={i} x={x(i)} y={H - 9} textAnchor="middle" fontSize="13" fill="#57534B">{t}</text>)}
      {dot && (
        <g className="graph-glide" style={{ transform: `translate(${dot.x}px, ${dot.y}px)` }}>
          <line y1="0" y2={base - dot.y} stroke="#8C877B" strokeDasharray="3 4" />
          <circle r="7" fill="#F2A625" stroke="#FFFFFF" strokeWidth="2.5" />
        </g>
      )}
    </>
  );
}
