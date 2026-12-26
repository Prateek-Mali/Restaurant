// Staff, admin and super admin parts from the TMC final design ("Elements: staff, admin, super admin").
// Used only in the New look; the Classic and Chilli looks keep the old parts.
import { TmcIcon } from './TmcIcon';
import { D, bare } from './Customer';

const card = { background: '#FFFFFF', border: `1px solid ${D.line}`, borderRadius: 18, boxSizing: 'border-box' };

// Status label: colour + icon + word, on soft.
export const STATUS = {
  placed: { word: 'New', color: '#A3341F', icon: 'new' },
  preparing: { word: 'Cooking', color: '#8A5300', icon: 'kitchen' },
  ready: { word: 'Ready', color: '#1E6B41', icon: 'food-ready' },
  served: { word: 'Served', color: '#2B5788', icon: 'eating' },
  reserved: { word: 'Reserved', color: '#5F4A86', icon: 'booking' },
  noshow: { word: 'No-show', color: D.mut, icon: 'no-show' },
};
export function StatusLabel({ status, icon, children }) {
  const s = STATUS[status] || STATUS.noshow;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', fontWeight: 600, fontSize: 16, padding: '5px 11px', borderRadius: 99, color: s.color, background: D.soft }}>
      <TmcIcon name={icon || s.icon} size={16} stroke={2.2} />
      {children || s.word}
    </span>
  );
}

// Table badge: 54 wide, table icon over the number, coloured by the order state.
export function TableBadge({ label, status, token }) {
  const color = token ? D.ink : (STATUS[status] || {}).color || D.ink;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontWeight: 700, minWidth: 54, height: 56, padding: '0 6px', boxSizing: 'border-box', borderRadius: 12, color, background: D.soft }}>
      <TmcIcon name={token ? 'token-screen' : 'table'} size={18} />
      <span style={{ fontSize: 18, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>{label}</span>
    </div>
  );
}

// Person avatar: two letters on soft, with name and role.
export function Person({ name = '', role, size = 42 }) {
  const two = name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontWeight: 700, fontSize: 16, width: size, height: size, borderRadius: size / 2, color: D.ink, background: D.soft }}>{two}</span>
      {role !== undefined && (
        <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <span style={{ fontWeight: 600 }}>{name}</span>
          <span style={{ fontSize: 16, color: D.mut }}>{role}</span>
        </span>
      )}
    </span>
  );
}

// Switch: 50x28, green when on, grey when off, 44 touch area.
export function Switch({ on, onClick, label, disabled }) {
  return (
    <button type="button" role="switch" aria-checked={!!on} aria-label={label} disabled={disabled} onClick={onClick} style={{ ...bare, opacity: disabled ? 0.55 : 1, width: 52, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, padding: 0 }}>
      <span style={{ width: 50, height: 28, borderRadius: 14, boxSizing: 'border-box', padding: 3, display: 'flex', justifyContent: on ? 'flex-end' : 'flex-start', background: on ? '#1E6B41' : 'var(--border-strong, #C9C4B8)', transition: 'background .15s' }}>
        <span style={{ width: 22, height: 22, borderRadius: 11, background: '#FFFFFF' }} />
      </span>
    </button>
  );
}

// Number card: icon square 44, small label, big number 24, line under it.
export function NumberCard({ icon = 'reports', label, value, delta, tone }) {
  const toneColor = tone === 'bad' ? '#A3341F' : tone === 'good' ? '#1E6B41' : D.mut;
  return (
    <div style={{ ...card, display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, padding: '16px 14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, width: 44, height: 44, borderRadius: 12, color: D.ink, background: D.soft }}>
        <TmcIcon name={icon} size={22} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <span style={{ fontSize: 16, color: D.mut, fontWeight: 500 }}>{label}</span>
        <span style={{ fontSize: 24, fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', lineHeight: 1.2, color: D.ink }}>{value}</span>
        {delta && <span style={{ fontSize: 16, color: toneColor }}>{delta}</span>}
      </div>
    </div>
  );
}

// Column heading for the kitchen board: icon, word, count, coloured on soft.
export function ColumnHeading({ status, label, count }) {
  const s = STATUS[status] || STATUS.noshow;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, borderRadius: 14, padding: '10px 14px', color: s.color, background: D.soft }}>
      <TmcIcon name={s.icon} size={24} stroke={2.1} />
      <span style={{ fontWeight: 700, fontSize: 19, flex: 1, minWidth: 0 }}>{label}</span>
      <span style={{ fontWeight: 700, fontSize: 19, fontVariantNumeric: 'tabular-nums' }}>{count}</span>
    </div>
  );
}

// Buttons from the staff board. kind: main | second | quiet | onblack | sayno | delete | kitchen
const KIND = {
  main: { background: D.a, color: '#FFFFFF' },
  second: { background: '#FFFFFF', color: D.ink, border: `1.5px solid ${D.line}` },
  quiet: { background: 'var(--linen, #EFECE5)', color: D.ink },
  onblack: { background: 'var(--brass-light, #F9E7C3)', color: 'var(--brass-dark, #8A5300)' },
  sayno: { background: '#FFFFFF', color: '#A3341F', border: `1.5px solid ${D.line}` },
  delete: { background: '#A3341F', color: '#FFFFFF' },
  kitchen: { background: D.a, color: '#FFFFFF', minHeight: 52, fontSize: 18, width: '100%' },
};
export function StaffButton({ kind = 'main', icon, children, style, ...rest }) {
  return (
    <button type="button" {...rest} style={{ ...bare, minHeight: 44, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontWeight: 600, whiteSpace: 'nowrap', borderRadius: 12, padding: '0 16px', ...KIND[kind], ...(rest.disabled ? { opacity: 0.55, cursor: 'default' } : null), ...style }}>
      {icon && <TmcIcon name={icon} size={19} stroke={2.1} />}
      {children}
    </button>
  );
}
export function IconButton({ icon, label, color = D.ink, style, ...rest }) {
  return (
    <button type="button" aria-label={label} title={label} {...rest} style={{ ...bare, width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 12, flexShrink: 0, color, background: D.soft, ...style }}>
      <TmcIcon name={icon} size={20} />
    </button>
  );
}

const LATE = { yellow: { background: 'var(--amber-bg, #F9E7C3)', border: `2px solid ${D.brass}` }, red: { background: '#FBE9E5', border: '2px solid #A3341F' } };
// Order ticket: table badge, time (late: 'yellow', then 'red'), reprint, numbered lines, big action button.
export function Ticket({ badge, time, late, where, onReprint, lines, action, fresh }) {
  return (
    <div style={{ ...card, display: 'flex', flexDirection: 'column', padding: 14, gap: 12, ...LATE[late], ...(fresh && { border: '2px solid #A3341F' }) }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {badge}
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 18, fontVariantNumeric: 'tabular-nums', color: late === 'red' ? '#A3341F' : D.ink }}>
            <TmcIcon name="time" size={18} stroke={2.2} />
            {time}{late === 'red' && ', late'}
          </span>
          <span style={{ color: D.mut, fontSize: 16 }}>{where}</span>
        </div>
        {fresh && <StatusLabel status="placed" />}
        {onReprint && <IconButton icon="print" label="Print kitchen slip again" color={D.mut} onClick={onReprint} />}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: `1px solid ${D.line}`, paddingTop: 12 }}>
        {lines.map((l, i) => (
          <div key={i} style={{ display: 'flex', gap: 10 }}>
            <span style={{ fontWeight: 700, fontSize: 19, fontVariantNumeric: 'tabular-nums', flexShrink: 0, textAlign: 'center', borderRadius: 8, background: D.soft, minWidth: 32, lineHeight: '30px', height: 30 }}>{l.qty}</span>
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, paddingTop: 3 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600, fontSize: 17 }}>{l.veg}{l.name}</span>
              {l.note && <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--brass-dark, #8A5300)' }}>{l.note}</span>}
              {l.ask && <span style={{ alignSelf: 'flex-start', marginTop: 3, padding: '3px 9px', borderRadius: 8, fontSize: 17, fontWeight: 700, color: '#A3341F', background: late === 'red' ? '#FFFFFF' : '#FBE9E5', overflowWrap: 'anywhere' }}>{l.ask}</span>}
            </div>
          </div>
        ))}
      </div>
      {action}
    </div>
  );
}

// Call strip: light yellow, icon, what the table wants, how long ago, Done.
export function CallStrip({ icon = 'call-waiter', title, sub, onDone, booking }) {
  return (
    <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 12, borderRadius: 14, flex: 1, minWidth: 'min(300px, 100%)', padding: '8px 8px 8px 14px', color: booking ? '#5F4A86' : 'var(--brass-dark, #8A5300)', background: booking ? D.soft : 'var(--brass-light, #F9E7C3)' }}>
      <TmcIcon name={icon} size={26} />
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
        <span style={{ fontWeight: 700 }}>{title}</span>
        <span style={{ fontSize: 16 }}>{sub}</span>
      </div>
      <StaffButton kind="second" icon="yes" onClick={onDone}>Done</StaffButton>
    </div>
  );
}

// Message card (offline, empty, problem): icon square, heading, line, optional button.
export function MessageCard({ icon = 'offline', title, text, action }) {
  return (
    <div style={{ ...card, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, textAlign: 'center', padding: 20, width: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 48, height: 48, borderRadius: 12, color: '#A3341F', background: D.soft }}>
        <TmcIcon name={icon} size={24} />
      </div>
      <h2 style={{ margin: 0, fontFamily: 'var(--font-head, inherit)', fontWeight: 700, letterSpacing: '-.01em', fontSize: 20, lineHeight: 1.2 }}>{title}</h2>
      {text && <span style={{ fontSize: 16, color: D.mut }}>{text}</span>}
      {action}
    </div>
  );
}

// The table drawing by type: 2 seats = round, 4 = square, 6 = long.
export const TABLE_TYPES = [[2, 'Round, 2 seats'], [4, 'Square, 4 seats'], [6, 'Long, 6 seats']];
const TOP_WIDTH = { 2: 68, 4: 96, 6: 124 };
export function TableShape({ seats = 4, chair = D.bd, top = '#FFFFFF', edge = 'var(--faint, #8C877B)', height = 104 }) {
  const w = TOP_WIDTH[seats] || TOP_WIDTH[4];
  const side = seats / 2;
  const gap = side === 3 ? 37 : 46;
  const xs = Array.from({ length: side }, (_, i) => 57 + (i - (side - 1) / 2) * gap);
  return (
    <svg width="100%" height={height} viewBox="0 0 140 104" aria-hidden="true">
      {xs.flatMap((x) => [4, 88].map((y) => <rect key={`${x}-${y}`} x={x} y={y} width="26" height="12" rx="6" fill={chair} />))}
      <rect x={70 - w / 2} y="18" width={w} height="68" rx={seats === 2 ? 34 : 16} fill={top} stroke={edge} strokeWidth="2" />
    </svg>
  );
}

// Pick a table's type by its drawing.
export function TableTypePicker({ value = 4, onChange, label = 'Table type' }) {
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', gap: 8 }}>
      {TABLE_TYPES.map(([n, name]) => (
        <button key={n} type="button" aria-pressed={n === value} aria-label={name} title={name} onClick={() => n !== value && onChange(n)} style={{ ...bare, flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: '8px 4px 6px', borderRadius: 12, fontSize: 15, fontWeight: n === value ? 700 : 500, color: D.ink, background: n === value ? D.linen : '#FFFFFF', boxShadow: `inset 0 0 0 ${n === value ? `2px ${D.a}` : `1.5px ${D.line}`}` }}>
          <TableShape seats={n} height={40} chair={n === value ? D.ink : D.bd} />
          {n} seats
        </button>
      ))}
    </div>
  );
}

// Table on the floor: the table drawing coloured by state, number and icon inside.
const FLOOR = {
  free: { chair: 'var(--border-strong, #C9C4B8)', top: '#FFFFFF', edge: 'var(--faint, #8C877B)', ink: D.ink, icon: 'add' },
  new: { chair: '#A3341F', top: '#A3341F', edge: '#A3341F', ink: '#FFFFFF', icon: 'new' },
  kitchen: { chair: D.brass, top: D.brass, edge: D.brass, ink: D.ink, icon: 'kitchen' },
  ready: { chair: '#1E6B41', top: '#1E6B41', edge: '#1E6B41', ink: '#FFFFFF', icon: 'food-ready' },
  paid: { chair: '#1E6B41', top: '#E3F1E8', edge: '#1E6B41', ink: '#1E6B41', icon: 'kitchen' },
  eating: { chair: D.ink, top: D.ink, edge: D.ink, ink: '#FFFFFF', icon: 'eating' },
  reserved: { chair: D.mut, top: D.linen, edge: D.mut, ink: D.ink, icon: 'booking' },
};
export function FloorTable({ state = 'free', seats = 4, number, big, small, onClick, ring }) {
  const f = FLOOR[state] || FLOOR.free;
  return (
    <button type="button" onClick={onClick} style={{ ...bare, ...card, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: 14, color: D.ink, outline: ring ? '2px solid #5F4A86' : 'none', outlineOffset: 2 }}>
      <div style={{ position: 'relative', width: 140, maxWidth: '100%', height: 104 }}>
        <TableShape seats={seats} chair={f.chair} top={f.top} edge={f.edge} />
        <div style={{ position: 'absolute', inset: '18px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: f.ink }}>
          <span style={{ fontWeight: 700, fontSize: 22, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>{number}</span>
          <TmcIcon name={f.icon} size={22} stroke={2} />
        </div>
      </div>
      <span style={{ fontWeight: 700, fontSize: 17, fontVariantNumeric: 'tabular-nums' }}>{big}</span>
      {small && <span style={{ fontSize: 16, color: D.mut, textAlign: 'center' }}>{small}</span>}
    </button>
  );
}

// Restaurant logo on the black bar: 42 square, yellow line, yellow letters.
export function BarLogo({ name = '' }) {
  const two = name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'R';
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxSizing: 'border-box', fontFamily: 'var(--font-head, inherit)', fontWeight: 700, letterSpacing: '-.01em', width: 42, height: 42, border: `1.5px solid ${D.brass}`, borderRadius: 10, color: D.brass, fontSize: 16 }}>
      {two}
    </div>
  );
}

// Token: 92x88 number tile; yellow when ready.
export function TokenTile({ number, ready }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 46, borderRadius: 12, minWidth: 92, height: 88, padding: '0 10px', boxSizing: 'border-box', background: ready ? D.brass : 'var(--side-line, #35332D)', color: ready ? 'var(--side-on-text, #1B1A17)' : '#FFFFFF', fontVariantNumeric: 'tabular-nums' }}>
      {number}
    </div>
  );
}

// Rank bar: dish photo, name, count, 10-high bar.
export function RankBar({ photo, name, right, share }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      {photo ? <img src={photo} alt="" onError={(e) => (e.target.style.visibility = 'hidden')} style={{ width: 40, height: 40, borderRadius: 9, objectFit: 'cover', flexShrink: 0, display: 'block' }} /> : <span style={{ width: 40, height: 40, borderRadius: 9, background: D.soft, flexShrink: 0 }} />}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <strong style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</strong>
          <span style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{right}</span>
        </div>
        <div style={{ height: 10, borderRadius: 5, background: D.soft }}>
          <div className="graph-grow" style={{ height: 10, borderRadius: 5, width: `${Math.max(2, Math.min(100, share))}%`, background: D.a }} />
        </div>
      </div>
    </div>
  );
}
