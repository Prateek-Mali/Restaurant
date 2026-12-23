import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { D, bare } from '../../components/tmc/Customer';
import { IconButton, Person, StaffButton, Switch, TableBadge } from '../../components/tmc/Staff';
import { TmcIcon } from '../../components/tmc/TmcIcon';
import { AMBER, BLUE, Empty, ErrorLine, IconBox, PageHead, Panel, Pill, PURPLE, Segments, col, field, line, page, small } from '../../components/tmc/Admin';
import { useNarrow } from '../../hooks/useNarrow';
import reservationService from '../../services/reservationService';

// "in 40 min", "in 5 h" or "20 min late" for a guest who has not come yet.
const wait = (at, now) => {
  const m = Math.round((new Date(at) - now) / 60000);
  const t = Math.abs(m) < 60 ? `${Math.abs(m)} min` : `${Math.floor(Math.abs(m) / 60)} h`;
  return m < 0 ? `${t} late` : m === 0 ? 'now' : `in ${t}`;
};

const HOUR = 110; // px per hour
const LANE = 60; // px per row of bookings
const NAME = 124; // px, the sticky first column
const LOOK = {
  booked: { word: 'Confirmed', icon: 'booking', color: PURPLE },
  seated: { word: 'Seated', icon: 'eating', color: BLUE },
  noshow: { word: 'No-show', icon: 'no-show', color: D.mut },
  requested: { word: 'Waiting', icon: 'call-waiter', color: AMBER },
  cancelled: { word: 'Cancelled', icon: 'close', color: D.mut },
};
const time = (d) => new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayTime = (d) => new Date(d).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const people = (n) => `${n} ${n === 1 ? 'person' : 'people'}`;
const hour = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;

function OnlineCard({ restaurantId }) {
  const [on, setOn] = useState(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    reservationService.getOnline().then(setOn).catch(() => {});
  }, []);
  if (on === null) return null;
  const link = `${window.location.origin}/book/${restaurantId}`;
  return (
    <Panel style={{ padding: '14px 18px' }}>
      <div style={{ ...line, gap: 14 }}>
        <IconBox icon="link" />
        <div style={{ ...col, flex: '1 1 220px' }}>
          <span style={{ fontWeight: 700 }}>Online booking</span>
          <span style={small}>{on ? 'Customers can ask for a table from your link' : 'Off: turn on to take requests from a link'}</span>
        </div>
        <Switch on={on} label="Online booking" onClick={async () => setOn(await reservationService.setOnline(!on))} />
        {on && (
          <StaffButton
            kind="second"
            icon={copied ? 'yes' : 'link'}
            title={link}
            onClick={() =>
              navigator.clipboard?.writeText(link).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }, () => window.prompt('Copy this link', link))
            }
          >
            {copied ? 'Copied' : 'Copy booking link'}
          </StaffButton>
        )}
      </div>
    </Panel>
  );
}

// Bookings screen of the 2nd design: one row per table (or per day in the week view), hours across.
// Bookings.jsx holds the data and the saving.
export function BookingsTmc({ restaurantId, view, setView, day, setDay, addDays, columns, lanes, minutesOf, START, END, LENGTH, isToday, now, list, requests, tables, selected, onSelect, onAddAt, onNew, onSave, error, children }) {
  const inAdmin = useLocation().pathname.startsWith('/admin');
  const phone = useNarrow(); // the timetable does not fit a phone: a list by time instead
  const scroller = useRef(null);
  const card = useRef(null);
  const x = (mins) => ((mins - START * 60) / 60) * HOUR;
  const width = (END - START) * HOUR;
  const nowX = x(minutesOf(now));
  const step = view === 'day' ? 1 : 7;
  const next = (list || []).filter((r) => r.status === 'booked' && new Date(r.at) > now - 30 * 60000).sort((a, b) => new Date(a.at) - new Date(b.at))[0];
  // The list is newer than the booking that was tapped, so take the fresh copy when there is one.
  const r = selected ? (list || []).find((b) => b._id === selected._id) || selected : phone ? null : next;

  // Open at an hour before now (or 6 pm), like a calendar.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = (Math.max(START, Math.min(new Date().getHours() - 1, 18)) - START) * HOUR;
  }, [view, START]);

  const pick = (b) => {
    onSelect(phone && r?._id === b._id ? null : b); // on a phone a second tap closes it
    if (phone) return;
    setTimeout(() => card.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  };
  // Phone: go to the request's day, with it open in the list.
  const openDay = (b) => {
    setView('day');
    setDay(new Date(new Date(b.at).setHours(0, 0, 0, 0)));
    onSelect(b);
  };
  const status = (s, kind, icon, word) => <StaffButton key={s + word} kind={kind} icon={icon} onClick={() => onSave({ status: s }, r._id)}>{word}</StaffButton>;

  const dateInput = <input type="date" aria-label="Go to date" value={day.toLocaleDateString('en-CA')} onChange={(e) => e.target.value && setDay(new Date(`${e.target.value}T00:00`))} style={{ ...field, width: phone ? 0 : 160, flex: phone ? '1 1 130px' : undefined, height: 44 }} />;

  // The chosen booking: its own card on a laptop, opened under its row on a phone (the row already says who and when).
  const details = r && (
    <>
      {!phone && <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <TableBadge label={r.table ? `T${r.table.tableNumber}` : 'Any'} status="reserved" />
        <div style={{ ...col, flex: 1 }}>
          <span style={{ fontWeight: 700, fontSize: 22, lineHeight: 1.2 }}>{r.name}</span>
          <span style={{ ...small, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}><TmcIcon name="people" size={16} />{people(r.people)}<TmcIcon name="time" size={16} />{isToday(new Date(r.at)) ? time(r.at) : dayTime(r.at)}</span>
        </div>
        {r.phone && <CallLink phone={r.phone} name={r.name} />}
      </div>}
      <div style={{ ...line, gap: 8 }}>
        {phone
          ? r.phone && <a href={`tel:${r.phone}`} style={{ ...bare, minHeight: 44, display: 'inline-flex', alignItems: 'center', gap: 8, padding: '0 14px', borderRadius: 12, background: D.soft, color: D.ink, fontWeight: 600, textDecoration: 'none' }}><TmcIcon name="call" size={20} />Call {r.phone}</a>
          : <Pill icon={(LOOK[r.status] || LOOK.booked).icon} color={(LOOK[r.status] || LOOK.booked).color}>{(LOOK[r.status] || LOOK.booked).word}</Pill>}
        <span style={small}>{r.source === 'online' ? 'Booked online by the customer' : `Taken by ${r.by || 'staff'}`}{r.phone && !phone ? `, ${r.phone}` : ''}</span>
      </div>
      {r.note && <span style={{ display: 'flex', gap: 8 }}><TmcIcon name="note" size={20} />{r.note}</span>}
      <select aria-label="Table" value={r.table?._id || ''} onChange={(e) => onSave({ table: e.target.value || null }, r._id)} style={field}>
        <option value="">Any table</option>
        {tables.map((t) => <option key={t._id} value={t._id}>Table {t.tableNumber}{t.area ? `, ${t.area}` : ''}</option>)}
      </select>
      <ErrorLine>{error}</ErrorLine>
      <div style={{ ...line, gap: 8 }}>
        {r.status === 'requested' && [status('booked', 'main', 'yes', 'Confirm'), status('cancelled', 'sayno', 'close', 'Reject')]}
        {r.status === 'booked' && [status('seated', 'main', 'eating', 'Seated'), status('noshow', 'second', 'no-show', 'No-show'), status('cancelled', 'sayno', 'close', 'Cancel')]}
        {['cancelled', 'noshow'].includes(r.status) && status('booked', 'quiet', 'booking', 'Book again')}
      </div>
    </>
  );

  const requestsPanel = (
    <Panel title="Requests waiting" icon="call-waiter" right={<Pill color={AMBER} background="var(--brass-light, #F9E7C3)">{requests.length}</Pill>}>
      {!requests.length && <Empty>No online requests right now.</Empty>}
      {requests.map((q) => (
        <div key={q._id} style={{ ...line, gap: 12, borderTop: `1px solid ${D.line}`, paddingTop: 14 }}>
          <Person name={q.name} size={46} />
          <button type="button" onClick={() => (phone ? openDay(q) : pick(q))} style={{ ...bare, ...col, flex: '1 1 150px', textAlign: 'left' }}>
            <span style={{ fontWeight: 700 }}>{q.name}</span>
            <span style={{ ...small, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}><TmcIcon name="people" size={16} />{q.people}<TmcIcon name="time" size={16} />{dayTime(q.at)}</span>
          </button>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {q.phone && <CallLink phone={q.phone} name={q.name} />}
            <StaffButton icon="yes" onClick={() => onSave({ status: 'booked' }, q._id)}>Confirm</StaffButton>
            <StaffButton kind="sayno" icon="close" onClick={() => onSave({ status: 'cancelled' }, q._id)}>Reject</StaffButton>
          </div>
        </div>
      ))}
    </Panel>
  );

  // Phone: who comes next, by time. Tap a row for its buttons.
  const row = (b) => {
    const s = LOOK[b.status] || LOOK.booked;
    const coming = b.status === 'booked' && isToday(new Date(b.at));
    const late = coming && new Date(b.at) < now;
    const open = r?._id === b._id;
    return (
      <div key={b._id} style={{ borderTop: `1px solid ${D.line}` }}>
        <button type="button" aria-expanded={open} onClick={() => pick(b)} style={{ ...bare, display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 72, padding: '10px 0', textAlign: 'left' }}>
          <span style={{ width: 76, flexShrink: 0, fontWeight: 700, fontSize: 18, fontVariantNumeric: 'tabular-nums' }}>{time(b.at)}</span>
          <span style={{ ...col, flex: 1 }}>
            <span style={{ fontWeight: 700, overflowWrap: 'anywhere', textDecoration: b.status === 'cancelled' ? 'line-through' : 'none' }}>{b.name}</span>
            <span style={{ ...small }}>{people(b.people)}{b.note ? ', has a note' : ''}</span>
            <span style={{ fontSize: 16, fontWeight: 600, color: late ? '#A3341F' : s.color }}>{coming ? (late ? wait(b.at, now) : `Comes ${wait(b.at, now)}`) : s.word}</span>
          </span>
          <span style={{ flexShrink: 0, minWidth: 52, padding: '8px 10px', boxSizing: 'border-box', borderRadius: 12, textAlign: 'center', fontWeight: 700, background: b.table ? D.soft : 'var(--brass-light, #F9E7C3)', color: b.table ? D.ink : AMBER }}>{b.table ? `T${b.table.tableNumber}` : 'No table'}</span>
        </button>
        {open && <div style={{ ...col, gap: 12, paddingBottom: 16 }}>{details}</div>}
      </div>
    );
  };
  const group = (title, items) => items.length > 0 && (
    <section key={title}>
      <h2 style={{ margin: '0 0 6px', fontSize: 17, fontWeight: 700, color: D.mut }}>{title} ({items.length})</h2>
      {items.map(row)}
    </section>
  );
  const byTime = [...(list || [])].sort((a, b) => new Date(a.at) - new Date(b.at));
  const of = (...st) => byTime.filter((b) => st.includes(b.status));
  const phoneList = list && (
    <div style={{ ...col, gap: 20 }}>
      {view === 'day' ? (
        <>
          {group('Still to come', of('booked'))}
          {group('Seated', of('seated'))}
          {group('Not confirmed yet', of('requested'))}
          {group('Cancelled or did not come', of('cancelled', 'noshow'))}
        </>
      ) : (
        columns.map((c) => group(`${isToday(c.date) ? 'Today, ' : ''}${c.date.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })}`, byTime.filter((b) => c.match(b) && !['cancelled', 'noshow'].includes(b.status))))
      )}
      {!byTime.length && <Empty>No bookings {view === 'day' ? (isToday(day) ? 'today' : 'on this day') : 'this week'}.</Empty>}
    </div>
  );

  return (
    <div style={{ ...page, ...(inAdmin ? null : { padding: 'clamp(14px, 4vw, 28px)', background: 'var(--bg, #FAF9F6)', minHeight: 'calc(100vh - 60px)', boxSizing: 'border-box' }) }}>
      <PageHead title="Bookings" sub={day.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}>
        <StaffButton icon="add" onClick={onNew}>New booking</StaffButton>
      </PageHead>
      {restaurantId && <OnlineCard restaurantId={restaurantId} />}
      {phone && requests.length > 0 && requestsPanel}

      <Panel>
        <div style={{ ...line, gap: 12 }}>
          <Segments options={[['day', 'Day', 'booking'], ['week', 'Week', 'menu']]} value={view} onChange={setView} />
          {phone && dateInput}
          <div style={{ ...line, gap: 6, marginLeft: 'auto', ...(phone && { width: '100%', justifyContent: 'space-between', flexWrap: 'nowrap' }) }}>
            <IconButton icon="back" color={D.mut} label={view === 'day' ? 'Previous day' : 'Previous week'} onClick={() => setDay(addDays(day, -step))} />
            <button type="button" onClick={() => setDay(new Date(new Date().setHours(0, 0, 0, 0)))} title="Go to today" style={{ ...bare, minHeight: 44, fontWeight: 700, fontSize: 18, whiteSpace: 'nowrap', padding: '0 10px' }}>
              {view === 'day' && isToday(day) ? 'Today, ' : ''}
              {columns.length && view === 'week' ? `${columns[0].date.toLocaleDateString([], { day: 'numeric', month: 'short' })} to ${columns[6].date.toLocaleDateString([], { day: 'numeric', month: 'short' })}` : day.toLocaleDateString([], { day: 'numeric', month: 'short' })}
            </button>
            <IconButton icon="next" color={D.mut} label={view === 'day' ? 'Next day' : 'Next week'} onClick={() => setDay(addDays(day, step))} />
            {!phone && dateInput}
          </div>
        </div>

        {phone ? phoneList : <div ref={scroller} style={{ overflowX: 'auto' }}>
          <div style={{ width: NAME + width }}>
            <div style={{ ...small, display: 'flex', fontWeight: 600, paddingBottom: 8 }}>
              <div style={{ width: NAME, flexShrink: 0, position: 'sticky', left: 0, zIndex: 3, background: '#FFFFFF' }}>{view === 'day' ? 'Table' : 'Day'}</div>
              {Array.from({ length: END - START }, (_, i) => <div key={i} style={{ width: HOUR, flexShrink: 0 }}>{hour(START + i)}</div>)}
            </div>
            {columns.map((c) => {
              const placed = lanes((list || []).filter(c.match));
              const height = LANE * Math.max(1, placed[0]?.of || 1);
              return (
                <div key={c.key} style={{ display: 'flex', borderTop: `1px solid ${D.line}` }}>
                  <div style={{ width: NAME, flexShrink: 0, height, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, position: 'sticky', left: 0, zIndex: 3, background: '#FFFFFF' }}>
                    <TmcIcon name={view === 'day' ? 'table' : 'booking'} size={20} />
                    <span style={{ ...col, lineHeight: 1.2 }}>
                      <span style={{ whiteSpace: 'nowrap' }}>{c.num !== undefined ? `${c.title} ${c.num}` : c.title.replace('Table ', 'T')}</span>
                      {c.sub && <span style={{ fontSize: 14, fontWeight: 500, color: D.mut, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 88 }}>{c.sub}</span>}
                    </span>
                  </div>
                  <div
                    onClick={(e) => {
                      const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
                      onAddAt(c, START * 60 + (px / HOUR) * 60);
                    }}
                    title="Tap an empty spot to add a booking"
                    style={{ position: 'relative', width, flexShrink: 0, height, cursor: 'copy', backgroundImage: `linear-gradient(to right, ${D.line} 1px, transparent 1px)`, backgroundSize: `${HOUR}px 100%` }}
                  >
                    {isToday(c.date) && nowX >= 0 && nowX <= width && <div style={{ position: 'absolute', top: 0, bottom: 0, left: nowX, width: 2, background: D.brass, pointerEvents: 'none' }} />}
                    {placed.map(({ r: b, lane }) => {
                      const s = LOOK[b.status] || LOOK.booked;
                      return (
                        <button
                          key={b._id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            pick(b);
                          }}
                          style={{ ...bare, position: 'absolute', top: lane * LANE + 6, height: LANE - 12, left: Math.max(0, x(minutesOf(b.at))) + 2, width: (LENGTH / 60) * HOUR - 4, borderRadius: 10, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-start', padding: '0 10px', overflow: 'hidden', textAlign: 'left', lineHeight: 1.25, color: s.color, background: b.status === 'requested' ? 'var(--brass-light, #F9E7C3)' : D.soft, boxShadow: r?._id === b._id ? `inset 0 0 0 2px ${D.a}` : 'none', textDecoration: b.status === 'cancelled' ? 'line-through' : 'none' }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, whiteSpace: 'nowrap' }}><TmcIcon name={s.icon} size={16} stroke={2.2} />{b.name}</span>
                          <span style={{ fontSize: 16, whiteSpace: 'nowrap' }}>{['noshow', 'cancelled'].includes(b.status) ? s.word : people(b.people)}{view === 'week' && b.table ? `, T${b.table.tableNumber}` : ''}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>}
        {list === null && <Empty>Loading…</Empty>}
        {list && !phone && view === 'day' && !tables.length && <Empty>No tables yet. The admin adds them under Tables & QR.</Empty>}
        {!phone && <div style={{ ...line, gap: 8 }}>
          {['booked', 'seated', 'noshow', 'requested'].map((s) => <Pill key={s} icon={LOOK[s].icon} color={LOOK[s].color}>{LOOK[s].word}</Pill>)}
        </div>}
      </Panel>

      {!phone && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(400px, 100%), 1fr))', gap: 18, alignItems: 'start' }}>
        {requestsPanel}

        <section ref={card} aria-label="Chosen booking" style={col}>
          <Panel>{r ? details : <Empty>Tap a booking to see it here.</Empty>}</Panel>
        </section>
      </div>}
      {children}
    </div>
  );
}

function CallLink({ phone, name }) {
  return (
    <a href={`tel:${phone}`} aria-label={`Call ${name}`} title={phone} style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 12, flexShrink: 0, color: D.ink, background: D.soft }}>
      <TmcIcon name="call" size={20} />
    </a>
  );
}
