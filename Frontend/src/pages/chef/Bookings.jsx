import { useEffect, useState } from 'react';
import reservationService from '../../services/reservationService';
import tableService from '../../services/tableService';

// Table bookings for a day: add one (phone call or walk-in), then mark seated / no-show / cancelled.
const today = () => new Date().toLocaleDateString('en-CA');
const input = { padding: '9px 11px', borderRadius: 10, border: '1px solid #E7DCCC', fontSize: 14, background: '#fff', fontFamily: 'inherit' };
const STATUS = { booked: ['Booked', '#2B2420'], seated: ['Seated', '#3F8F5F'], cancelled: ['Cancelled', '#B3ABA1'], noshow: ['No-show', '#C24A26'] };
const empty = { name: '', phone: '', people: 2, time: '20:00', table: '', note: '' };

export function Bookings() {
  const [date, setDate] = useState(today());
  const [list, setList] = useState(null);
  const [tables, setTables] = useState([]);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState('');

  const load = () => reservationService.getForDay(date).then(setList).catch(() => setList([]));
  useEffect(() => {
    setList(null);
    load();
  }, [date]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    tableService.getAllTables().then(setTables).catch(() => {});
  }, []);

  async function add(e) {
    e.preventDefault();
    setError('');
    try {
      await reservationService.create({
        name: form.name,
        phone: form.phone,
        note: form.note,
        people: Number(form.people),
        at: new Date(`${date}T${form.time}`).toISOString(),
        table: form.table || null,
      });
      setForm(empty);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save the booking');
    }
  }

  async function update(id, patch) {
    try {
      await reservationService.update(id, patch);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update');
    }
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  return (
    <div style={{ padding: 28, background: '#FAF6F0', minHeight: 'calc(100vh - 60px)', boxSizing: 'border-box', fontFamily: "'Public Sans', system-ui, sans-serif", color: '#2B2420' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 22, flex: 1 }}>Table bookings</div>
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} style={input} />
      </div>

      <form onSubmit={add} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, background: '#fff', border: '1px solid #EFE6DA', borderRadius: 16, padding: 14, marginBottom: 16 }}>
        <input required maxLength={60} placeholder="Name" value={form.name} onChange={set('name')} style={{ ...input, flex: '1 1 140px' }} />
        <input type="tel" maxLength={20} placeholder="Phone" value={form.phone} onChange={set('phone')} style={{ ...input, flex: '1 1 120px' }} />
        <input type="number" min={1} max={100} required value={form.people} onChange={set('people')} title="People" style={{ ...input, width: 70 }} />
        <input type="time" required value={form.time} onChange={set('time')} style={input} />
        <select value={form.table} onChange={set('table')} style={input}>
          <option value="">Any table</option>
          {tables.map((t) => (
            <option key={t._id} value={t._id}>
              Table {t.tableNumber}
              {t.area ? ` · ${t.area}` : ''}
            </option>
          ))}
        </select>
        <input maxLength={200} placeholder="Note (birthday, high chair…)" value={form.note} onChange={set('note')} style={{ ...input, flex: '2 1 180px' }} />
        <button type="submit" style={{ ...input, background: '#2B2420', color: '#fff', fontWeight: 800, cursor: 'pointer', border: 0 }}>
          + Add booking
        </button>
      </form>
      {error && <div style={{ color: '#C24A26', fontSize: 13, fontWeight: 600, marginBottom: 12 }}>{error}</div>}

      {list === null && <div style={{ color: '#8C8073' }}>Loading…</div>}
      {list && !list.length && <div style={{ color: '#8C8073' }}>No bookings for this day.</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {(list || []).map((r) => {
          const [label, color] = STATUS[r.status];
          return (
            <div key={r._id} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', background: '#fff', border: '1px solid #EFE6DA', borderRadius: 14, padding: '12px 14px', opacity: ['cancelled', 'noshow'].includes(r.status) ? 0.6 : 1 }}>
              <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 18, width: 80 }}>{new Date(r.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</div>
              <div style={{ flex: 1, minWidth: 180 }}>
                <div style={{ fontWeight: 700 }}>
                  {r.name} · {r.people} {r.people === 1 ? 'person' : 'people'}
                  {r.table ? ` · Table ${r.table.tableNumber}` : ''}
                </div>
                <div style={{ fontSize: 12.5, color: '#8C8073' }}>
                  {r.phone && <a href={`tel:${r.phone}`} style={{ color: '#DE5B33' }}>{r.phone}</a>}
                  {r.note ? ` · ${r.note}` : ''}
                  {r.by ? ` · taken by ${r.by}` : ''}
                </div>
              </div>
              <span style={{ fontSize: 12, fontWeight: 800, color }}>{label}</span>
              {r.status === 'booked' && (
                <div style={{ display: 'flex', gap: 6 }}>
                  {[['seated', 'Seated'], ['noshow', 'No-show'], ['cancelled', 'Cancel']].map(([s, l]) => (
                    <button key={s} onClick={() => update(r._id, { status: s })} style={{ ...input, padding: '6px 10px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                      {l}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
