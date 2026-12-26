import { useEffect, useRef, useState } from 'react';
import reservationService from '../../services/reservationService';
import tableService from '../../services/tableService';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { useIsNew } from '../../hooks/useLook';
import { BookingsTmc } from '../admin/BookingsTmc';
import { OnOff } from '../../components/admin/Classic';
import { Problem } from '../../components/Problem';
import { useSwitch } from '../../hooks/useSwitch';
import { useCopy } from '../../hooks/useCopy';
import { isOpen } from '../../utils/bookingTime';
import { say } from '../../utils/say';
import { apiMessage } from '../../utils/apiMessage';

// Calendar of table bookings.
// Day view: one column per table (plus "Any table"). Week view: one column per day.
// Tap an empty spot to add a booking there; tap a booking to confirm / seat / cancel it.
// ponytail: every booking is drawn 90 minutes long; add a length field if restaurants need it.
const START = 8; // 8 AM
const END = 24; // midnight
const HOUR = 56; // px per hour
const LENGTH = 90; // minutes a booking is drawn for

const ymd = (d) => d.toLocaleDateString('en-CA');
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const midnight = (d) => new Date(new Date(d).setHours(0, 0, 0, 0));
const clock = (d) => new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const hourLabel = (h) => (h === 12 ? 'Noon' : h === 24 ? '12 AM' : h > 12 ? `${h - 12} PM` : `${h} AM`);
const minutesOf = (d) => new Date(d).getHours() * 60 + new Date(d).getMinutes();

const COLORS = {
  requested: { bg: 'var(--amber-bg, #FFF4D6)', edge: '#D69E2E', text: 'var(--amber, #8A5A00)', label: 'Request' },
  booked: { bg: 'var(--accent-light, #FEECEC)', edge: 'var(--accent, #DC2626)', text: 'var(--text, #111111)', label: 'Booked' },
  seated: { bg: 'var(--green-bg, #E3F1E7)', edge: 'var(--green, #15803D)', text: 'var(--green, #2F6B47)', label: 'Seated' },
  cancelled: { bg: 'var(--soft, #F3F4F6)', edge: 'var(--border-strong, #D1D5DB)', text: 'var(--faint, #9CA3AF)', label: 'Cancelled' },
  noshow: { bg: 'var(--soft, #F3F4F6)', edge: 'var(--accent-dark, #B91C1C)', text: 'var(--faint, #9CA3AF)', label: 'No-show' },
};
const input = { padding: '9px 11px', borderRadius: 10, border: '1px solid var(--border, #E5E7EB)', fontSize: 'var(--fs-14, 14px)', background: '#fff', fontFamily: 'inherit', color: 'var(--text, #111111)', boxSizing: 'border-box' };
const pill = (active) => ({ border: 0, padding: '7px 16px', borderRadius: 8, fontWeight: 700, fontSize: 'var(--fs-13-5, 13.5px)', cursor: 'pointer', fontFamily: 'inherit', background: active ? '#fff' : 'transparent', color: active ? 'var(--text, #111111)' : 'var(--muted, #6B7280)', boxShadow: active ? '0 1px 3px rgba(0,0,0,0.12)' : 'none' });
const smallBtn = { ...input, padding: '7px 12px', fontSize: 'var(--fs-13, 13px)', fontWeight: 700, cursor: 'pointer' };
const solidBtn = (background) => ({ ...smallBtn, background, color: '#fff', border: 0 });
const DARK = 'var(--text, #111111)';
const muted = { color: 'var(--muted, #6B7280)', fontSize: 'var(--fs-13, 13px)' };
const redText = { color: 'var(--accent-dark, #B91C1C)', fontSize: 'var(--fs-13, 13px)', fontWeight: 600 };
const cut = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };

// Side-by-side lanes for bookings that overlap in one column.
function lanes(list) {
  const ends = [];
  const placed = list.map((r) => {
    const s = minutesOf(r.at);
    let lane = ends.findIndex((e) => e <= s);
    if (lane === -1) lane = ends.length;
    ends[lane] = s + LENGTH;
    return { r, lane };
  });
  return placed.map((p) => ({ ...p, of: ends.length }));
}

function OnlineSwitch({ restaurantId }) {
  const { on, flip, busy, problem } = useSwitch(reservationService.getOnline, reservationService.setOnline, 'online booking');
  const link = `${window.location.origin}/book/${restaurantId}`;
  const [copied, copy] = useCopy(link);
  if (on === null) return problem;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', background: '#fff', border: '1px solid var(--border, #E5E7EB)', borderRadius: 14, padding: '12px 16px', marginBottom: 14 }}>
      {problem}
      <div style={{ flex: '1 1 240px' }}>
        <div style={{ fontWeight: 700, fontSize: 'var(--fs-14, 14px)' }}>Online booking: {on ? 'ON' : 'OFF'}</div>
        <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', color: 'var(--muted, #6B7280)', marginTop: 2 }}>
          {on ? 'Customers can request a table from your booking link. You confirm each one.' : 'Turn on to let customers request a table from a link (Instagram, Google, WhatsApp).'}
        </div>
      </div>
      {on && (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flex: '1 1 260px' }}>
          <input readOnly value={link} onFocus={(e) => e.target.select()} style={{ ...input, flex: 1, minWidth: 0, fontSize: 'var(--fs-12-5, 12.5px)' }} />
          <button onClick={copy} style={smallBtn}>{copied ? 'Copied ✓' : 'Copy'}</button>
        </div>
      )}
      <OnOff on={on} onClick={flip} disabled={busy} size={44} aria-label="Online booking" />
    </div>
  );
}

export function Bookings() {
  const isNew = useIsNew();
  const { user } = useAuth();
  const socket = useSocket();
  const [view, setView] = useState('day');
  const [day, setDay] = useState(() => midnight(new Date()));
  const [list, setList] = useState(null);
  const [requests, setRequests] = useState([]);
  const [tables, setTables] = useState([]);
  const [panel, setPanel] = useState(null); // { add: {…form} } or { r: booking }
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false); // bookings did not load
  const [noTables, setNoTables] = useState(false); // tables did not load
  const shownKey = useRef(''); // the dates the list on screen belongs to
  const [now, setNow] = useState(new Date());
  const scroller = useRef(null);

  const days = view === 'day' ? [day] : [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(day, i - day.getDay()));
  const key = `${view}${ymd(day)}`;

  async function load() {
    try {
      const [l, q] = await Promise.all([reservationService.getRange(ymd(days[0]), ymd(days.at(-1))), reservationService.getRequests()]);
      setList(l);
      setRequests(q);
      shownKey.current = key;
      setFailed(false);
    } catch {
      if (shownKey.current !== key) setList(null); // never show another day's bookings under this one
      setFailed(true);
    }
  }

  useEffect(() => {
    load();
    const t = setInterval(() => {
      setNow(new Date());
      load();
    }, 60000);
    return () => clearInterval(t);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!socket) return undefined;
    socket.emit('join_kitchen', localStorage.getItem('token'));
    socket.on('booking_request', load);
    return () => socket.off('booking_request', load);
  }, [socket, key]); // eslint-disable-line react-hooks/exhaustive-deps

  function loadTables() {
    tableService.getAllTables().then((l) => { setTables(l); setNoTables(false); }).catch(() => setNoTables(true));
  }
  useEffect(loadTables, []);

  // Open scrolled to an hour before now (or 6 PM), like a calendar.
  useEffect(() => {
    const h = Math.max(START, Math.min(new Date().getHours() - 1, 18));
    if (scroller.current) scroller.current.scrollTop = (h - START) * HOUR;
  }, [view]);

  async function save(patch, id) {
    if (saving) return;
    setError('');
    setSaving(true);
    try {
      if (id) await reservationService.update(id, patch);
      else await reservationService.create(patch);
      say('Booking saved');
      setPanel(null);
      load();
    } catch (err) {
      setError(apiMessage(err, 'Could not save this booking. Check the internet and try again.'));
    }
    setSaving(false);
  }

  const columns =
    view === 'day'
      ? [
          { key: 'any', title: 'Any table', date: day, table: '', match: (r) => !r.table },
          ...tables.map((t) => ({ key: t._id, title: `Table ${t.tableNumber}`, sub: t.area, date: day, table: t._id, match: (r) => r.table?._id === t._id })),
        ]
      : days.map((d) => ({ key: ymd(d), title: d.toLocaleDateString([], { weekday: 'short' }), num: d.getDate(), date: d, table: '', match: (r) => ymd(new Date(r.at)) === ymd(d) }));

  const today = ymd(now);
  const topOf = (d) => ((minutesOf(d) - START * 60) / 60) * HOUR; // px from the top of the calendar
  const nowTop = topOf(now);
  const nowShown = nowTop >= 0 && nowTop <= (END - START) * HOUR;

  // Open the side panel: { r: booking } or { add: form }.
  function open(next) {
    setError('');
    setPanel(next);
  }
  // The next half hour from this time that is open and still has a free table. Never in the past.
  function nextFree(from, table) {
    const HALF = 30 * 60000;
    const first = Math.ceil(Math.max(from, Date.now()) / HALF) * HALF;
    for (let t = first; t < first + 48 * HALF; t += HALF) {
      const d = new Date(t);
      const held = (list || []).filter((r) => ['requested', 'booked', 'seated'].includes(r.status) && Math.abs(new Date(r.at) - t) < LENGTH * 60000);
      const full = table ? held.some((r) => r.table?._id === table) : tables.length > 0 && held.length >= tables.length;
      if (isOpen(user?.restaurant || {}, d.getHours() + d.getMinutes() / 60) && !full) return d;
    }
    return new Date(first);
  }
  const openForm = (date, time, table) => {
    const at = new Date(`${ymd(date)}T${time}`);
    const d = at < Date.now() ? nextFree(at, table) : at;
    open({ add: { name: '', phone: '', people: 2, date: ymd(d), time: d.toTimeString().slice(0, 5), table, note: '' } });
  };
  const openNew = () => {
    const d = nextFree(ymd(day) > today ? new Date(`${ymd(day)}T20:00`) : now, '');
    openForm(d, d.toTimeString().slice(0, 5), '');
  };

  // Add a booking at this minute of the day (rounded to the half hour).
  function openAddAt(col, minute) {
    const mins = Math.min(END * 60 - 30, Math.round(minute / 30) * 30);
    const time = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    openForm(col.date, time, col.table);
  }

  const openAdd = (col, e) => openAddAt(col, START * 60 + ((e.clientY - e.currentTarget.getBoundingClientRect().top) / HOUR) * 60);

  const retry = () => {
    load();
    if (noTables) loadTables();
  };
  const problem = (
    <>
      {(failed || noTables) && <Problem onRetry={retry} style={isNew ? { marginBottom: 0 } : undefined}>Could not load the {failed ? 'bookings' : 'tables'}. {failed && list ? 'What you see may be old. ' : ''}Check the internet and try again.</Problem>}
      {error && !panel && <Problem onClose={() => setError('')}>{error}</Problem>}
    </>
  );

  if (isNew)
    return (
      <BookingsTmc
        {...{ problem, saving, failed, noTables, view, setView, day, setDay, addDays, columns, lanes, minutesOf, START, END, LENGTH, now, list, requests, tables, error }}
        restaurantId={user?.role === 'admin' && user.restaurant?.id}
        isToday={(d) => ymd(d) === today}
        selected={panel?.r}
        onSelect={(r) => open({ r })}
        onAddAt={openAddAt}
        onNew={openNew}
        onSave={save}
      >
        {panel?.add && <Panel key="add" panel={panel} tables={tables} error={error} saving={saving} onClose={() => setPanel(null)} onSave={save} />}
      </BookingsTmc>
    );

  return (
    <div style={{ padding: '20px 24px', background: 'var(--bg, #F7F7F7)', minHeight: 'calc(100vh - 60px)', boxSizing: 'border-box', fontFamily: 'var(--font, Inter), system-ui, sans-serif', color: 'var(--text, #111111)' }}>
      {problem}
      {user?.role === 'admin' && user.restaurant && <OnlineSwitch restaurantId={user.restaurant.id} />}

      {requests.length > 0 && (
        <div style={{ background: 'var(--amber-bg, #FFF4D6)', border: '1.5px dashed #D69E2E', borderRadius: 14, padding: '12px 14px', marginBottom: 14 }}>
          <div style={{ fontWeight: 800, fontSize: 'var(--fs-14, 14px)', color: 'var(--amber, #8A5A00)', marginBottom: 8 }}>
            {requests.length} online {requests.length === 1 ? 'request' : 'requests'} waiting. Call the customer, then confirm.
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {requests.map((r) => (
              <div key={r._id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 'var(--fs-13-5, 13.5px)' }}>
                <span style={{ fontWeight: 700, cursor: 'pointer' }} onClick={() => setPanel({ r })}>
                  {r.name} · {r.people} people · {new Date(r.at).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}{r.table ? ` · Table ${r.table.tableNumber}` : ''}
                </span>
                <a href={`tel:${r.phone}`} style={{ color: 'var(--accent, #DC2626)', fontWeight: 600 }}>{r.phone}</a>
                <span style={{ flex: 1 }} />
                <button disabled={saving} onClick={() => save({ status: 'booked' }, r._id)} style={solidBtn(DARK)}>Confirm</button>
                <button disabled={saving} onClick={() => save({ status: 'cancelled' }, r._id)} style={smallBtn}>Reject</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontSize: 26, flex: '1 1 auto' }}>
          <b>{day.toLocaleDateString([], { month: 'long' })}</b> {day.getFullYear()}
          {view === 'day' && <span style={{ fontSize: 'var(--fs-15, 15px)', color: 'var(--muted, #6B7280)', marginLeft: 10 }}>{day.toLocaleDateString([], { weekday: 'long', day: 'numeric' })}</span>}
        </div>
        <div style={{ display: 'flex', background: 'var(--soft, #F3F4F6)', borderRadius: 10, padding: 3 }}>
          <button onClick={() => setView('day')} style={pill(view === 'day')}>Day</button>
          <button onClick={() => setView('week')} style={pill(view === 'week')}>Week</button>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button aria-label="Previous" onClick={() => setDay(addDays(day, view === 'day' ? -1 : -7))} style={smallBtn}>‹</button>
          <button onClick={() => setDay(midnight(new Date()))} style={smallBtn}>Today</button>
          <button aria-label="Next" onClick={() => setDay(addDays(day, view === 'day' ? 1 : 7))} style={smallBtn}>›</button>
        </div>
        <input type="date" aria-label="Go to date" value={ymd(day)} onChange={(e) => e.target.value && setDay(midnight(new Date(`${e.target.value}T00:00`)))} style={input} />
        <button onClick={openNew} style={{ ...solidBtn('var(--accent, #DC2626)'), padding: '9px 14px' }}>+ New booking</button>
      </div>

      {/* Calendar grid */}
      <div ref={scroller} style={{ background: '#fff', border: '1px solid var(--soft, #F3F4F6)', borderRadius: 16, overflow: 'auto', maxHeight: 'calc(100vh - 230px)', minHeight: 360 }}>
        <div style={{ display: 'flex', minWidth: 'fit-content' }}>
          {/* Hours */}
          <div style={{ width: 62, flexShrink: 0, position: 'sticky', left: 0, zIndex: 6, background: '#fff', borderRight: '1px solid var(--soft, #F3F4F6)' }}>
            <div style={{ height: 54, position: 'sticky', top: 0, background: '#fff', zIndex: 7, borderBottom: '1px solid var(--soft, #F3F4F6)' }} />
            <div style={{ position: 'relative', height: (END - START) * HOUR }}>
              {Array.from({ length: END - START }, (_, i) => (
                <div key={i} style={{ position: 'absolute', top: i * HOUR - 7, right: 8, fontSize: 'var(--fs-11, 11px)', color: 'var(--faint, #9CA3AF)', display: i ? 'block' : 'none' }}>
                  {hourLabel(START + i)}
                </div>
              ))}
              {days.some((d) => ymd(d) === today) && nowShown && (
                <div style={{ position: 'absolute', top: nowTop - 7, right: 6, fontSize: 'var(--fs-11, 11px)', fontWeight: 800, color: '#E5483B', background: '#fff' }}>{clock(now)}</div>
              )}
            </div>
          </div>

          {columns.map((col) => {
            const isToday = ymd(col.date) === today;
            const items = lanes((list || []).filter(col.match));
            return (
              <div key={col.key} style={{ flex: '1 0 130px', minWidth: 130, borderRight: '1px solid var(--soft, #F3F4F6)' }}>
                <div style={{ height: 54, position: 'sticky', top: 0, zIndex: 5, background: '#fff', borderBottom: '1px solid var(--soft, #F3F4F6)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                  {col.num !== undefined ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 'var(--fs-15, 15px)', fontWeight: 600, color: isToday ? 'var(--text, #111111)' : 'var(--muted, #6B7280)' }}>
                      {col.title}
                      <span style={{ minWidth: 28, height: 28, borderRadius: 999, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: isToday ? '#E5483B' : 'transparent', color: isToday ? '#fff' : 'var(--text, #111111)', fontWeight: 800 }}>{col.num}</span>
                    </div>
                  ) : (
                    <>
                      <div style={{ fontWeight: 800, fontSize: 'var(--fs-14, 14px)' }}>{col.title}</div>
                      {col.sub && <div style={{ fontSize: 'var(--fs-11, 11px)', color: 'var(--muted, #6B7280)' }}>{col.sub}</div>}
                    </>
                  )}
                </div>
                <div
                  onClick={(e) => openAdd(col, e)}
                  title="Tap to add a booking here"
                  style={{ position: 'relative', height: (END - START) * HOUR, cursor: 'copy', background: `repeating-linear-gradient(to bottom, #F3F4F6 0, #F3F4F6 1px, transparent 1px, transparent ${HOUR}px)` }}
                >
                  {isToday && nowShown && (
                    <div style={{ position: 'absolute', left: 0, right: 0, top: nowTop, height: 2, background: '#E5483B', zIndex: 1, pointerEvents: 'none' }} />
                  )}
                  {items.map(({ r, lane, of }) => {
                    const c = COLORS[r.status];
                    return (
                      <div
                        key={r._id}
                        onClick={(e) => {
                          e.stopPropagation();
                          open({ r });
                        }}
                        style={{
                          position: 'absolute',
                          top: Math.max(0, topOf(r.at)) + 1,
                          height: (LENGTH / 60) * HOUR - 3,
                          left: `calc(${(lane / of) * 100}% + 3px)`,
                          width: `calc(${100 / of}% - 6px)`,
                          boxSizing: 'border-box',
                          background: c.bg,
                          border: r.status === 'requested' ? `1.5px dashed ${c.edge}` : 'none',
                          borderLeft: `4px solid ${c.edge}`,
                          borderRadius: 8,
                          padding: '4px 7px',
                          overflow: 'hidden',
                          cursor: 'pointer',
                          zIndex: 2,
                          color: c.text,
                          textDecoration: r.status === 'cancelled' ? 'line-through' : 'none',
                        }}
                      >
                        <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 800, ...cut }}>{r.name}</div>
                        <div style={{ fontSize: 'var(--fs-11-5, 11.5px)', ...cut }}>
                          {clock(r.at)} · {r.people}p{view === 'week' && r.table ? ` · T${r.table.tableNumber}` : ''}
                        </div>
                        <div style={{ fontSize: 'var(--fs-10-5, 10.5px)', fontWeight: 700, opacity: 0.85 }}>{c.label}{r.source === 'online' ? ' · online' : ''}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {list === null && !failed && <div style={{ ...muted, marginTop: 8 }}>Loading…</div>}
      {list && view === 'day' && tables.length === 0 && !noTables && <div style={{ ...muted, marginTop: 8 }}>No tables yet. The admin adds them under Tables, QR & settings.</div>}

      {panel && <Panel key={panel.r?._id || 'add'} panel={panel} tables={tables} error={error} saving={saving} onClose={() => setPanel(null)} onSave={save} />}
    </div>
  );
}

// Add form, or one booking's details with its buttons.
function Panel({ panel, tables, error, saving, onClose, onSave }) {
  const [form, setForm] = useState(panel.add);
  const r = panel.r;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const tableSelect = (value, onChange) => (
    <select value={value} onChange={onChange} disabled={saving} style={{ ...input, width: '100%' }} aria-label="Table">
      <option value="">Any table</option>
      {tables.map((t) => (
        <option key={t._id} value={t._id}>
          Table {t.tableNumber}
          {t.area ? ` · ${t.area}` : ''}
        </option>
      ))}
    </select>
  );

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(43,36,32,0.4)', zIndex: 70, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 420, background: 'var(--bg, #F7F7F7)', borderRadius: 18, padding: 20, boxSizing: 'border-box', maxHeight: '90vh', overflowY: 'auto' }}>
        {form ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSave({ name: form.name, phone: form.phone, note: form.note, people: Number(form.people), table: form.table || null, at: new Date(`${form.date}T${form.time}`).toISOString() });
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 18 }}>New booking</div>
            <input required autoFocus maxLength={60} placeholder="Name" value={form.name} onChange={set('name')} style={input} />
            <input type="tel" maxLength={20} placeholder="Phone" value={form.phone} onChange={set('phone')} style={input} />
            <div style={{ display: 'flex', gap: 8 }}>
              <input required type="date" min={ymd(new Date())} value={form.date} onChange={set('date')} style={{ ...input, flex: 1 }} aria-label="Date" />
              <input required type="time" step={900} value={form.time} onChange={set('time')} style={{ ...input, flex: 1 }} aria-label="Time" />
              <input required type="number" min={1} max={100} value={form.people} onChange={set('people')} style={{ ...input, width: 70 }} aria-label="People" title="People" />
            </div>
            {tableSelect(form.table, set('table'))}
            <input maxLength={200} placeholder="Note (birthday, high chair…)" value={form.note} onChange={set('note')} style={input} />
            {error && <div style={redText}>{error}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" onClick={onClose} style={smallBtn}>Close</button>
              <button type="submit" disabled={saving} style={solidBtn(DARK)}>{saving ? 'Saving…' : 'Save booking'}</button>
            </div>
          </form>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 18, flex: 1 }}>{r.name}</div>
              <span style={{ fontSize: 'var(--fs-12, 12px)', fontWeight: 800, color: COLORS[r.status].edge }}>{COLORS[r.status].label}</span>
            </div>
            <div style={{ fontSize: 'var(--fs-14, 14px)' }}>
              {new Date(r.at).toLocaleString([], { weekday: 'long', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · {r.people} {r.people === 1 ? 'person' : 'people'}
            </div>
            {r.phone && (
              <a href={`tel:${r.phone}`} style={{ color: 'var(--accent, #DC2626)', fontWeight: 700, fontSize: 'var(--fs-14, 14px)' }}>
                📞 {r.phone}
              </a>
            )}
            {r.note && <div style={{ fontSize: 'var(--fs-13-5, 13.5px)', color: 'var(--muted, #4B5563)' }}>Note: {r.note}</div>}
            <div style={{ fontSize: 'var(--fs-12, 12px)', color: 'var(--muted, #6B7280)' }}>{r.source === 'online' ? 'Booked online by the customer' : `Taken by ${r.by || 'staff'}`}</div>
            <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 700, color: 'var(--muted, #6B7280)', marginTop: 4 }}>Table</div>
            {tableSelect(r.table?._id || '', (e) => onSave({ table: e.target.value || null }, r._id))}
            {error && <div style={redText}>{error}</div>}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
              {r.status === 'requested' && (
                <>
                  <button disabled={saving} onClick={() => onSave({ status: 'booked' }, r._id)} style={solidBtn(DARK)}>Confirm</button>
                  <button disabled={saving} onClick={() => onSave({ status: 'cancelled' }, r._id)} style={smallBtn}>Reject</button>
                </>
              )}
              {r.status === 'booked' && (
                <>
                  <button disabled={saving} onClick={() => onSave({ status: 'seated' }, r._id)} style={solidBtn('var(--green, #15803D)')}>Seated</button>
                  <button disabled={saving} onClick={() => onSave({ status: 'noshow' }, r._id)} style={smallBtn}>No-show</button>
                  <button disabled={saving} onClick={() => onSave({ status: 'cancelled' }, r._id)} style={smallBtn}>Cancel</button>
                </>
              )}
              {['cancelled', 'noshow'].includes(r.status) && (
                <button disabled={saving} onClick={() => onSave({ status: 'booked' }, r._id)} style={smallBtn}>Book again</button>
              )}
              <span style={{ flex: 1 }} />
              <button onClick={onClose} style={smallBtn}>Close</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
