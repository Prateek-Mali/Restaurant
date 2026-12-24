import { useEffect, useState } from 'react';
import udhaarService from '../../services/udhaarService';
import { remember, seen } from '../../utils/offlineOrders';
import { formatCurrency } from '../../utils/formatCurrency';
import { useAction } from '../../hooks/useAction';
import { Problem } from '../Problem';
import { Btn, C, Field, Modal } from '../../pages/super/ui';

const quiet = { color: C.muted, fontSize: 'var(--fs-13, 13px)' };

// Who pays this bill later? Pick from the udhaar book, or add a new person.
export function UdhaarPicker({ rid, amount, onPick, onClose }) {
  const [people, setPeople] = useState(null);
  const [old, setOld] = useState(false); // no internet: the names saved on this device
  const [search, setSearch] = useState('');
  const [phone, setPhone] = useState('');
  const [adding, setAdding] = useState(false);
  const { run, busy, problem } = useAction();

  useEffect(() => {
    udhaarService.list().then((all) => {
      setPeople(all);
      // Only what is needed to pick a name without internet; never the whole phone number.
      remember(rid, { udhaar: all.map((c) => ({ _id: c._id, name: c.name, phone: c.phone && `…${c.phone.slice(-4)}`, due: c.due })) });
    }).catch(() => { setOld(true); setPeople(seen(rid).udhaar || []); });
  }, [rid]);

  const q = search.trim().toLowerCase();
  const found = (people || []).filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q));
  const save = (e) => {
    e.preventDefault();
    return run(async () => onPick(await udhaarService.add({ name: search, phone })), 'Could not add this customer.');
  };
  return (
    <Modal title={`Udhaar ${formatCurrency(amount)}: who pays later?`} onClose={busy() ? undefined : onClose}>
      {problem}
      {old && <Problem>No internet. You can pick a customer this device already knows, but not add a new one.</Problem>}
      {adding ? (
        <form onSubmit={save}>
          <Field label="Name" autoFocus required maxLength={60} value={search} onChange={(e) => setSearch(e.target.value)} />
          <Field label="Mobile number (optional)" type="tel" inputMode="tel" autoComplete="off" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} hint="Lets you send a WhatsApp reminder" />
          <div style={{ display: 'flex', gap: 8 }}>
            <Btn onClick={() => setAdding(false)} disabled={busy()} style={{ minHeight: 48 }}>Back</Btn>
            <Btn kind="dark" type="submit" disabled={busy() || search.trim().length < 2} style={{ minHeight: 48, flex: 1 }}>{busy() ? 'Saving…' : 'Add and give udhaar'}</Btn>
          </div>
        </form>
      ) : (
        <>
          <Field label="Find by name or number" autoFocus value={search} maxLength={60} onChange={(e) => setSearch(e.target.value)} />
          <div style={{ maxHeight: '40vh', overflowY: 'auto', marginBottom: 12 }}>
            {!people && <span style={quiet}>Loading…</span>}
            {people && !found.length && <span style={quiet}>{q ? 'Nobody with this name yet.' : 'The udhaar book is empty.'}</span>}
            {found.map((c) => (
              <button key={c._id} type="button" onClick={() => onPick(c)} style={{ font: 'inherit', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, width: '100%', minHeight: 52, padding: '8px 4px', border: 0, borderBottom: `1px solid ${C.line}`, background: 'none', color: C.ink, textAlign: 'left', cursor: 'pointer' }}>
                <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}><b>{c.name}</b>{c.phone && <span style={{ ...quiet, display: 'block' }}>{c.phone}</span>}</span>
                <span style={{ ...quiet, flexShrink: 0 }}>{c.due > 0 ? `Owes ${formatCurrency(c.due)}` : ''}</span>
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Btn onClick={onClose} style={{ minHeight: 48 }}>Close</Btn>
            {!old && <Btn kind="dark" onClick={() => setAdding(true)} style={{ minHeight: 48, flex: 1 }}>+ New customer</Btn>}
          </div>
        </>
      )}
    </Modal>
  );
}
