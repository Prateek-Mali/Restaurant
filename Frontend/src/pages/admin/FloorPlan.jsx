import { useEffect, useRef, useState } from 'react';
import tableService from '../../services/tableService';
import { useAuth } from '../../hooks/useAuth';
import { useAction } from '../../hooks/useAction';
import { Problem } from '../../components/Problem';
import { Room, TableArt } from '../../components/site/Room';
import { TablesSwitch } from '../../components/admin/PageSwitch';
import { PageHead, page } from '../../components/tmc/Admin';
import { StaffButton, TABLE_TYPES } from '../../components/tmc/Staff';
import { useIsNew } from '../../hooks/useLook';
import { Btn, PageTitle } from '../super/ui';
import { apiMessage } from '../../utils/apiMessage';
import { fits, onFreePlace, onRoom } from '../../utils/floorPlan';
import '../../styles/site.css';

const PARTS = [['wash', 'Washrooms'], ['counter', 'Counter'], ['kitchen', 'Kitchen']];

// Floor plan side of the admin's Tables page.
export function FloorPlan() {
  const isNew = useIsNew();
  const { user } = useAuth();
  const sub = 'Place the tables as in your real room. Customers see this plan when they book.';
  const see = () => window.open(`/book/${user.restaurant.id}`, '_blank', 'noopener');
  return (
    <div>
      {isNew ? (
        <div style={{ ...page, marginBottom: 18 }}>
          <PageHead title="Tables" sub={sub}><StaffButton kind="second" icon="booking" onClick={see}>See the booking page</StaffButton></PageHead>
          <TablesSwitch />
        </div>
      ) : (
        <>
          <TablesSwitch style={{ marginBottom: 20 }} />
          <PageTitle title="Tables" subtitle={sub} action={<Btn onClick={see}>See the booking page</Btn>} />
        </>
      )}
      <Planner />
    </div>
  );
}

// The owner arranges the tables to match the real room. Every change is saved at once.
function Planner() {
  const [plan, setPlan] = useState(null); // { room, tables }
  const [failed, setFailed] = useState(false);
  const [pick, setPick] = useState(null); // id of the chosen table
  const [note, setNote] = useState('');
  const [state, setState] = useState(''); // '', 'saving', 'saved'
  const [unsaved, setUnsaved] = useState(null); // { text, again }: the last save failed
  const { run, busy, problem } = useAction();
  const latest = useRef(null);
  const sending = useRef(false);
  const ask = useRef(null); // the box that asks which kind of table to add
  const warn = (text) => setNote(<span className="err">{text}</span>);

  function show(next) {
    latest.current = next;
    setPlan(next);
  }
  function load() {
    setFailed(false);
    setUnsaved(null);
    setNote('');
    tableService.getFloorPlan().then(show).catch(() => setFailed(true));
  }
  useEffect(load, []);

  // One save at a time; changes made meanwhile go in the next one.
  async function send() {
    if (sending.current) return;
    sending.current = true;
    setState('saving');
    setUnsaved(null);
    let sent;
    try {
      do {
        sent = latest.current;
        await tableService.saveFloorPlan(sent);
      } while (sent !== latest.current);
      setState('saved');
    } catch (err) {
      setState('');
      setUnsaved({ text: apiMessage(err, 'Not saved. Check the internet and try again.'), again: err.response?.status === 409 ? load : send });
    }
    sending.current = false;
  }
  function change(next) {
    setNote('');
    show(next);
    send();
  }
  const withTable = (t) => ({ ...latest.current, tables: latest.current.tables.map((x) => (x._id === t._id ? t : x)) });

  if (failed) return <Problem onRetry={load}>Could not load the floor plan. Check the internet and try again.</Problem>;
  if (!plan) return <div style={{ color: 'var(--muted, #6B7280)' }}>Loading the floor plan…</div>;

  const { room, tables } = plan;
  const chosen = tables.find((t) => t._id === pick);
  const homeless = tables.filter((t) => t.x === null).map((t) => t.tableNumber);
  const noFit = (t) => warn(`Table ${t.tableNumber} does not fit there.`);

  const save = (t) => (fits(t, tables, room) ? change(withTable(t)) : noFit(t));

  function setSeats(seats) {
    const next = { ...chosen, seats };
    if (next.x !== null && !fits(next, tables, room)) return noFit(next);
    run(async () => {
      await tableService.setSeats(next._id, seats);
      change(withTable(next));
    }, 'Could not change the seats.');
  }

  function add(seats) {
    ask.current.close();
    let tableNumber = 1;
    while (tables.some((t) => t.tableNumber === tableNumber)) tableNumber++;
    const spot = onFreePlace({ seats, turn: false }, tables, room);
    if (!spot) return warn('There is no free space for that table. Move a table first.');
    run(async () => {
      const { _id } = await tableService.createTable(tableNumber, seats);
      change({ ...latest.current, tables: [...latest.current.tables, { ...spot, _id, tableNumber }] });
      setPick(_id);
      setNote(`Table ${tableNumber} with ${seats} seats is added. Drag it into place, then print its QR code on the Tables page, under QR & settings.`);
    }, 'Could not add the table.');
  }

  function remove({ _id, tableNumber }) {
    if (!window.confirm(`Remove Table ${tableNumber}? Its printed QR code will stop working.`)) return;
    run(async () => {
      await tableService.deleteTable(_id);
      setPick(null);
      change({ ...latest.current, tables: latest.current.tables.filter((t) => t._id !== _id) }); // saves the others where they stand
      setNote(`Table ${tableNumber} is removed.`);
    }, 'Could not remove the table.');
  }

  function toggle(part, word) {
    const next = { ...room, [part]: !room[part] };
    const stuck = tables.filter((t) => onRoom(t, next)).map((t) => t.tableNumber);
    if (stuck.length) return warn(`Move table ${stuck.join(', ')} first, to make room for the ${word.toLowerCase()}.`);
    // Tables that had no place may fit now.
    const all = [...tables];
    all.forEach((t, i) => { if (t.x === null) all[i] = onFreePlace(t, all, next) || t; });
    change({ room: next, tables: all });
  }

  const pill = (label, pressed, onClick) => <button key={label} type="button" className="pill" aria-pressed={pressed} disabled={busy()} onClick={onClick}>{label}</button>;

  return (
    <div className="site">
      {problem}
      <div className="planner">
        <div className="map">
          {unsaved ? (
            <Problem onRetry={unsaved.again} style={{ marginBottom: 0 }}>{unsaved.text}</Problem>
          ) : (
            <p className="say" role="status">{note || (state === 'saving' ? 'Saving…' : state === 'saved' ? 'All changes are saved.' : 'Drag a table to move it.')}</p>
          )}
          <Room room={room} tables={tables} stateOf={(t) => (t._id === pick ? 'mine' : 'free')} onPick={(t) => { setPick(t._id); setNote(''); }} onMove={save} />
        </div>
        <div className="sheet tools">
          <p><strong>{tables.length} tables, {tables.reduce((n, t) => n + t.seats, 0)} seats.</strong> Drag a table to move it.</p>
          {homeless.length > 0 && <p className="err">No free space for table {homeless.join(', ')}. Hide a part of the room, or move the tables closer.</p>}
          <button type="button" className="btn" disabled={busy()} onClick={() => ask.current.showModal()}>{busy() ? 'Please wait…' : '+ Add a table'}</button>
          <div role="group" aria-label="Selected table">
            <h3>{chosen ? `Table ${chosen.tableNumber}` : 'Change a table'}</h3>
            {chosen ? (
              <div className="acts">
                {[2, 4, 6].map((n) => pill(`${n} seats`, chosen.seats === n, () => chosen.seats !== n && setSeats(n)))}
                {chosen.seats !== 4 && pill('Turn', undefined, () => save({ ...chosen, turn: !chosen.turn }))}
                <button type="button" className="pill remove" disabled={busy() || state === 'saving'} onClick={() => remove(chosen)}>Remove table</button>
              </div>
            ) : (
              <p>Tap a table on the plan to change its seats or remove it.</p>
            )}
          </div>
          <div role="group" aria-label="Show in the room">
            <h3>Show in the room</h3>
            <div className="acts">{PARTS.map(([part, word]) => pill(word, room[part], () => toggle(part, word)))}</div>
          </div>
        </div>
      </div>
      <dialog ref={ask} className="kinds" aria-labelledby="kinds-title" onClick={(e) => e.target === ask.current && ask.current.close()}>
        <div>
          <h2 id="kinds-title">Which kind of table?</h2>
          <div className="choices">
            {TABLE_TYPES.map(([seats, name]) => <button key={seats} type="button" onClick={() => add(seats)}><TableArt t={{ seats }} state="free" />{name}</button>)}
          </div>
          <button type="button" className="btn line" onClick={() => ask.current.close()}>Cancel</button>
        </div>
      </dialog>
    </div>
  );
}
