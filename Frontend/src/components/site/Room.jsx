import { useRef, useState } from 'react';
import { H, W, box, fits, place, size } from '../../utils/floorPlan';

// The floor plan of the public website and of the admin's Floor plan page (styles/site.css).
// The room is 700 wide and 880 high; everything is placed in these units, so it fits any screen.

// The room itself: washrooms, counter and kitchen show only when the owner keeps them on.
function Walls({ room }) {
  const door = (d) => <path d={d} fill="none" stroke="#5B0E1E" strokeWidth="2.5" />;
  const gap = (x, y, w, h) => <rect x={x} y={y} width={w} height={h} fill="#FFFDF8" />;
  const stool = (x, y, i) => <circle key={`${x}${y}`} cx={x} cy={y} r="13" fill={i % 2 ? '#8C2F4B' : '#2F6D73'} opacity=".55" />;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <defs><pattern id="tile" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M44 0H0V44" fill="none" stroke="#F0E3CD" strokeWidth="1.5" /></pattern></defs>
      <rect x="5" y="5" width={W - 10} height={H - 10} fill="#FFFDF8" /><rect x="5" y="5" width={W - 10} height={H - 10} fill="url(#tile)" />
      {room.wash && <g>
        <rect x="5" y="5" width={W - 10} height="125" fill="#E3EFF0" />
        {[120, 180, 240, 400, 460, 520].map((x) => <g key={x} fill="#fff" stroke="#8FB0B3" strokeWidth="2.5"><path d={`M${x} 10V66H${x + 60}V10`} fill="none" /><rect x={x + 18} y="13" width="24" height="10" rx="3" /><ellipse cx={x + 30} cy="37" rx="11" ry="14" /></g>)}
        {[45, 85, 615, 655].map((x) => <circle key={x} cx={x} cy="30" r="14" fill="#fff" stroke="#8FB0B3" strokeWidth="2.5" />)}
        <path d="M5 130H695M350 5V130" stroke="#5B0E1E" strokeWidth="8" />
        <text x="150" y="108">Ladies</text><text x="560" y="108">Gents</text>
        {gap(290, 124, 46, 12)}{door('M290 130V176A46 46 0 0 0 336 130')}{gap(400, 124, 46, 12)}{door('M446 130V176A46 46 0 0 1 400 130')}
      </g>}
      {room.counter && <g>
        <path d="M24 318V172Q24 152 44 152H242" fill="none" stroke="#8A4B2A" strokeWidth="26" />
        <path d="M24 318V172Q24 152 44 152H242" fill="none" stroke="#A9653C" strokeWidth="14" />
        {[[82, 184], [124, 184], [166, 184], [208, 184], [56, 218], [56, 260], [56, 302]].map(([x, y], i) => stool(x, y, i))}
      </g>}
      {room.kitchen && <g>
        <rect x="500" y="430" width="195" height="445" fill="#EFE9E1" />
        {[545, 615, 685].map((y) => <g key={y} fill="#fff" stroke="#A89B8C" strokeWidth="2.5"><rect x="510" y={y} width="56" height="62" rx="4" />{[[526, 18], [550, 18], [526, 44], [550, 44]].map(([x, d]) => <circle key={x + d} cx={x} cy={y + d} r="8" />)}</g>)}
        <rect x="640" y="540" width="46" height="150" rx="4" fill="#B98A66" /><rect x="640" y="705" width="46" height="90" rx="4" fill="#fff" stroke="#A89B8C" strokeWidth="2.5" />
        <g fill="#fff" stroke="#A89B8C" strokeWidth="2.5"><rect x="510" y="816" width="110" height="46" rx="4" /><rect x="518" y="824" width="42" height="30" rx="6" /><rect x="569" y="824" width="42" height="30" rx="6" /></g>
        <path d="M500 875V430H695" fill="none" stroke="#5B0E1E" strokeWidth="8" />
        <text x="620" y="490">Kitchen</text>
        {gap(494, 446, 12, 56)}{door('M500 502H556A56 56 0 0 0 500 446')}
      </g>}
      <rect x="5" y="5" width={W - 10} height={H - 10} fill="none" stroke="#5B0E1E" strokeWidth="10" />
      {[[0, 400], [0, 560], [0, 700]].map(([x, y]) => <rect key={y} x={x} y={y} width="10" height="90" fill="#A9D6DE" stroke="#5B0E1E" strokeWidth="2" />)}
      {[70, 350].map((x) => <rect key={x} x={x} y={H - 10} width="90" height="10" fill="#A9D6DE" stroke="#5B0E1E" strokeWidth="2" />)}
      {gap(200, H - 12, 100, 14)}{door(`M200 ${H - 5}V${H - 55}A50 50 0 0 1 250 ${H - 5}A50 50 0 0 1 300 ${H - 55}V${H - 5}`)}
      <text x="250" y="812">Entrance</text>
    </svg>
  );
}

const TOP = { free: '#F6B52E', booked: '#DDD0BE', small: '#FFFDF8', mine: '#1E6B41' };
const SEAT = { free: '#0D5055', booked: '#B7A894', small: '#E3D6C3', mine: '#5B0E1E' };
// Chairs as x, y, angle, before the table is turned.
const CHAIRS = {
  2: [[-41, 0, 90], [41, 0, 90]],
  4: [[0, -42, 0], [0, 42, 0], [-42, 0, 90], [42, 0, 90]],
  6: [-38, 0, 38].flatMap((x) => [[x, -42, 0], [x, 42, 0]]),
};

export function TableArt({ t, state }) {
  const [w, h] = size(t);
  const look = { fill: TOP[state], stroke: state === 'small' || state === 'booked' ? '#A08B76' : '#5B0E1E', strokeWidth: 3, strokeDasharray: state === 'small' ? '7 5' : undefined };
  return (
    <svg viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} aria-hidden="true">
      <g transform={t.turn ? 'rotate(90)' : undefined}>
        {CHAIRS[t.seats].map(([x, y, a]) => <rect key={`${x} ${y}`} x="-14" y="-10" width="28" height="20" rx="8" fill={SEAT[state]} transform={`translate(${x} ${y}) rotate(${a})`} />)}
        {t.seats === 2 ? <circle r="30" {...look} /> : t.seats === 4 ? <rect x="-33" y="-33" width="66" height="66" rx="10" {...look} /> : <rect x="-59" y="-33" width="118" height="66" rx="16" {...look} />}
        {state === 'booked' && <path d="M-21 21 21-21" stroke="#A08B76" strokeWidth="3" />}
      </g>
      {t.tableNumber && <text y="10">{t.tableNumber}</text>}
    </svg>
  );
}

const WORD = { free: 'available', booked: 'booked', small: 'too small for your party', mine: 'your table' };

// stateOf(table) → free, booked, small or mine. onPick: a table was tapped.
// onMove(table): only for the admin; makes the tables movable by finger, mouse and arrow keys.
// dim: the tables are being checked again. No onPick and no onMove: only a picture.
export function Room({ room, tables, stateOf, onPick, onMove, dim }) {
  const ref = useRef(null);
  const [drag, setDrag] = useState(null); // { t: table while it moves, dx, dy: finger to its middle }

  const at = (e) => {
    const r = ref.current.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
  };
  const down = (t) => (e) => {
    if (!onMove) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x, y] = at(e);
    onPick?.(t);
    setDrag({ t, dx: t.x - x, dy: t.y - y });
  };
  const near = (n, max) => Math.min(max - 40, Math.max(40, Math.round(n / 5) * 5));
  const move = (e) => {
    if (!drag) return;
    const [x, y] = at(e);
    setDrag({ ...drag, t: { ...drag.t, x: near(x + drag.dx, W), y: near(y + drag.dy, H) } });
  };
  const up = () => {
    const old = drag && tables.find((t) => t._id === drag.t._id);
    // A tap that shook by a few units is not a move.
    if (old && Math.hypot(old.x - drag.t.x, old.y - drag.t.y) > 5) onMove(drag.t);
    setDrag(null);
  };
  const keys = (t) => (e) => {
    const d = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
    if (!onMove || !d) return;
    e.preventDefault();
    onPick?.(t);
    onMove({ ...t, x: t.x + d[0], y: t.y + d[1] });
  };

  return (
    <div className={`room ${onMove ? 'edit' : ''} ${dim ? 'dim' : ''}`} ref={ref}>
      <Walls room={room} />
      {tables.filter((t) => t.x !== null).map((saved) => {
        const held = drag?.t._id === saved._id;
        const t = held ? drag.t : saved;
        const [x, y, w, h] = box(t);
        const state = stateOf(t);
        return (
          <button
            key={t._id}
            type="button"
            className={`spot ${state} ${held ? 'held' : ''} ${held && !fits(t, tables, room) ? 'bad' : ''}`}
            style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(h / H) * 100}%` }}
            aria-label={onMove ? `Table ${t.tableNumber}, ${t.seats} seats. Drag, or use the arrow keys to move` : `Table ${t.tableNumber}, ${t.seats} seats, ${place(t, room)}, ${WORD[state]}`}
            aria-pressed={state === 'mine'}
            disabled={!onPick && !onMove}
            onClick={(e) => (!onMove || !e.detail) && onPick?.(saved)} // when moving, onPointerDown has already picked it
            onPointerDown={down(saved)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={() => setDrag(null)}
            onKeyDown={keys(saved)}
          >
            <TableArt t={t} state={state} />
          </button>
        );
      })}
    </div>
  );
}

export const Key = () => (
  <ul className="key">
    {[['free', 'Available'], ['mine', 'Your table'], ['booked', 'Booked'], ['small', 'Too small']].map(([s, word]) => (
      <li key={s}>
        <svg width="24" height="24" viewBox="-14 -14 28 28" aria-hidden="true">
          <rect x="-11" y="-11" width="22" height="22" rx="6" fill={TOP[s]} stroke={s === 'free' || s === 'mine' ? '#5B0E1E' : '#A08B76'} strokeWidth="2" strokeDasharray={s === 'small' ? '4 3' : undefined} />
          {s === 'booked' && <path d="M-7 7 7-7" stroke="#A08B76" strokeWidth="2" />}
        </svg>
        {word}
      </li>
    ))}
  </ul>
);
