import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import waitingService from '../../services/waitingService';
import { useAction } from '../../hooks/useAction';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { people } from '../../utils/bookingTime';
import { isMobile, waUrl } from '../../utils/whatsapp';
import { Problem } from '../Problem';
import { Btn, C, Card, ErrorText, Field } from '../../pages/super/ui';

const EMPTY = { name: '', people: '2', phone: '' };
const tap = { minHeight: 44 };

// People waiting for a table at busy hours, first come first. On top of the Bookings page.
export function WaitingList() {
  const { user } = useAuth();
  const socket = useSocket();
  const inAdmin = useLocation().pathname.startsWith('/sonnet');
  const [list, setList] = useState(null);
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState(null);
  const [wrong, setWrong] = useState('');
  const { run, busy, problem } = useAction();

  const load = () => waitingService.list().then((l) => { setList(l); setFailed(false); }).catch(() => setFailed(true));
  useEffect(() => {
    load();
    const again = setInterval(load, 30000); // also keeps the minutes right
    return () => clearInterval(again);
  }, []);
  useEffect(() => {
    if (!socket) return undefined;
    const join = () => socket.emit('join_kitchen', localStorage.getItem('token'));
    join();
    socket.on('connect', join);
    socket.on('waiting_changed', load);
    return () => { socket.off('connect', join); socket.off('waiting_changed', load); };
  }, [socket]);

  async function save(e) {
    e.preventDefault();
    const n = Number(form.people);
    if (!form.name.trim()) return setWrong('Enter a name');
    if (!(n >= 1 && n <= 100)) return setWrong('People must be 1 to 100');
    if (form.phone.trim() && !isMobile(form.phone)) return setWrong('Enter a 10-digit mobile number, or leave it empty');
    setWrong('');
    if (await run(() => waitingService.add({ name: form.name.trim(), people: n, phone: form.phone.trim() }), 'Could not add them to the waiting list.', 'add', `${form.name.trim()} is on the waiting list`)) setForm(null);
    return load();
  }
  const set = (w, status) => run(() => waitingService.setStatus(w._id, status), 'Could not change the waiting list.', w._id, 'Waiting list saved').then(load);
  const field = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) });

  return (
    <div className="waiting-list" style={{ padding: inAdmin ? '0 0 20px' : '16px 16px 0', color: C.ink, fontSize: 16 }}>
      {problem}
      <Card style={{ padding: '14px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <strong style={{ flex: '1 1 160px', fontSize: 18 }}>Waiting list{list?.length ? ` (${list.length})` : ''}</strong>
          {!form && <Btn kind="primary" style={tap} onClick={() => { setForm(EMPTY); setWrong(''); }}>Add to waiting list</Btn>}
        </div>
        {failed && <Problem onRetry={load} style={{ margin: '12px 0 0' }}>Could not load the waiting list. {list ? 'What you see may be old. ' : ''}Check the internet and try again.</Problem>}
        {list && !list.length && !form && <div style={{ color: C.muted, marginTop: 4 }}>Nobody is waiting. When all tables are full, add people here.</div>}
        {form && (
          <form onSubmit={save} style={{ marginTop: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', columnGap: 12 }}>
              <Field label="Name" autoFocus maxLength={60} {...field('name')} />
              <Field label="People" type="number" inputMode="numeric" min={1} max={100} {...field('people')} />
              <Field label="Mobile number (optional)" type="tel" maxLength={16} {...field('phone')} />
            </div>
            <ErrorText>{wrong}</ErrorText>
            <div style={{ display: 'flex', gap: 8 }}>
              <Btn kind="primary" type="submit" style={tap} disabled={busy('add')}>{busy('add') ? 'Adding…' : 'Add'}</Btn>
              <Btn style={tap} onClick={() => setForm(null)}>Cancel</Btn>
            </div>
          </form>
        )}
        {(list || []).map((w, i) => {
          const mins = Math.max(0, Math.floor((Date.now() - new Date(w.createdAt)) / 60000));
          return (
            <div key={w._id} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', borderTop: `1px solid ${C.line}`, marginTop: 12, paddingTop: 12 }}>
              <div style={{ flex: '1 1 180px', minWidth: 0, overflowWrap: 'anywhere' }}>
                <strong>{i + 1}. {w.name}</strong>, {people(w.people)}
                <div style={{ color: C.muted }}>
                  Waiting {mins} min{w.status === 'called' && <strong style={{ color: C.good }}>, told that the table is ready</strong>}
                  {w.phone && <>, <a href={`tel:${w.phone}`} style={{ color: C.ink }}>{w.phone}</a></>}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {w.phone ? (
                  <a href={waUrl(w.phone, `Hello ${w.name}, your table for ${w.people} at ${user?.restaurant?.name || 'our restaurant'} is ready. Please come to the counter.`)} target="_blank" rel="noreferrer" onClick={() => set(w, 'called')} style={{ display: 'inline-flex', alignItems: 'center', boxSizing: 'border-box', minHeight: 44, padding: '0 16px', borderRadius: 10, border: `1.5px solid ${C.line}`, color: C.ink, fontWeight: 700, fontSize: 'var(--fs-13, 13px)', textDecoration: 'none' }}>
                    WhatsApp: table ready
                  </a>
                ) : w.status !== 'called' && <Btn style={tap} disabled={busy(w._id)} onClick={() => set(w, 'called')}>Called</Btn>}
                <Btn kind="primary" style={tap} disabled={busy(w._id)} onClick={() => set(w, 'seated')}>Seated</Btn>
                <Btn style={tap} disabled={busy(w._id)} onClick={() => set(w, 'left')}>Left</Btn>
              </div>
            </div>
          );
        })}
      </Card>
    </div>
  );
}
