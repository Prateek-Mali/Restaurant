import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import orderService from '../../services/orderService';
import menuService from '../../services/menuService';
import tableService from '../../services/tableService';
import { formatCurrency } from '../../utils/formatCurrency';
import { PAY_MODES, discountOff, discountProblem } from '../../utils/payment';
import { Guests, guestCount } from '../../components/chef/Guests';
import { useHappyMenu } from '../../hooks/useHappyMenu';
import { OldPrice } from '../../components/OldPrice';
import { dishName } from '../../utils/happyHour';
import { Problem } from '../../components/Problem';
import { BillPrint, PrinterLink } from '../../components/BillPrint';
import { printBill } from '../../utils/printBill';
import { SendBill } from '../../components/SendBill';
import { useIsNew } from '../../hooks/useLook';
import { QuickBillTmc } from './QuickBillTmc';
import { discountAbout, nextOfflineNo, noAnswer } from '../../utils/offlineOrders';
import { askBox } from '../../utils/askBox';
import { TAKEAWAY, billPlaces, isTakeaway } from '../../utils/quickBill';
import { apiMessage } from '../../utils/apiMessage';
import { OptionPicker } from '../../components/customer/OptionPicker';

// Quick bill: the cashier taps dishes and prints a bill, with or without internet.
// The menu is saved on this device; each bill goes into a waiting list on the device
// and is uploaded by itself whenever the internet is there (the server skips repeats).
const load = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
// The bill being made, kept for an hour in this tab, so a look at All bills or a refresh loses nothing.
const readDraft = (key) => {
  try {
    const d = JSON.parse(sessionStorage.getItem(key));
    return d && Date.now() - d.at < 3600000 ? d : {};
  } catch {
    return {};
  }
};
const saveDraft = (key, d) => {
  try {
    if (d.lines.length) sessionStorage.setItem(key, JSON.stringify({ ...d, at: Date.now() }));
    else sessionStorage.removeItem(key);
  } catch { /* storage is blocked */ }
};
const KEEP = new Error('The cashier went back'); // not a separate bill after all
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);

export function QuickBill() {
  const { user } = useAuth();
  const isNew = useIsNew();
  const inAdmin = useLocation().pathname.startsWith('/sonnet');
  const rid = user?.restaurant?.id || 'x';
  const cacheKey = `qbMenu:${rid}`;
  const queueKey = `qbQueue:${rid}`;
  const draftKey = `qbDraft:${rid}`;
  const [draft] = useState(() => readDraft(draftKey));

  const [cache, setCache] = useState(() => {
    const old = load(cacheKey, null);
    return old && { ...old, tables: billPlaces(old.tables, rid) }; // saved before Takeaway was a choice
  }); // { tables, tableId, menu, info, at }
  const [queue, setQueue] = useState(() => {
    // ponytail: first version saved bills under a wrong key; move them over. Remove after Feb 2027.
    const old = load('qbQueue:[object Object]', []);
    if (old.length) save(queueKey, [...load(queueKey, []), ...old]);
    localStorage.removeItem('qbQueue:[object Object]');
    localStorage.removeItem('qbMenu:[object Object]');
    return load(queueKey, []);
  });
  const [payMode, setPayMode] = useState('cash');
  const [online, setOnline] = useState(navigator.onLine);
  const [place, setPlace] = useState(draft.place || ''); // where the bill is for: nothing until it is picked
  const separate = useRef(''); // the table whose open bill the cashier was already told about
  const [lines, setLines] = useState(draft.lines || []);
  const [search, setSearch] = useState('');
  const [picking, setPicking] = useState(null);
  const [disc, setDisc] = useState(draft.disc || { type: 'amount', value: '' });
  const [guests, setGuests] = useState(draft.guests || '');
  const [bill, setBill] = useState(null);
  const [error, setError] = useState('');
  const [noMenu, setNoMenu] = useState(false); // the last try to load the menu failed
  const syncing = useRef(false);
  const making = useRef(false); // a bill is on its way: a second tap must not make it again
  useEffect(() => {
    if (!making.current) saveDraft(draftKey, { lines, disc, guests, place });
  }, [draftKey, lines, disc, guests, place]);

  // The device's storage is the real list: write it at once, so an upload started right
  // after a new bill already sees it.
  const setQueueSaved = (fn) => {
    const next = fn(load(queueKey, []));
    save(queueKey, next);
    setQueue(next);
  };

  // Fresh menu for the chosen table (its area's prices) whenever the internet is there.
  async function refreshMenu(tableId) {
    setNoMenu(false);
    try {
      const tables = await tableService.getAllTables();
      const places = billPlaces(tables, rid);
      const table = places.find((t) => t._id === tableId) || places[0];
      const [menu, info] = await Promise.all([menuService.getMenu(table.tableId), tableService.resolveTable((tables[0] || table).tableId)]);
      const next = {
        tables: places,
        tableId: table._id,
        menu,
        info,
        at: Date.now(),
      };
      save(cacheKey, next);
      setCache(next);
    } catch {
      setNoMenu(true); // a menu saved earlier stays
    }
  }

  // Upload the bills made without internet. asked: the one whose Try again was tapped, only that one may open a box.
  async function sync(asked) {
    const waiting = load(queueKey, []).filter((b) => !b.error && (!asked || b.clientId === asked.clientId)).slice(0, 20); // 20 at a time: the server takes no huge uploads
    if (syncing.current || !waiting.length || !navigator.onLine) return;
    syncing.current = true;
    try {
      const { results } = await orderService.uploadOfflineBills(waiting, { about: asked && `Table ${asked.tableNumber}: ${formatCurrency(asked.printedTotal)}` });
      const saved = new Set(results.filter((r) => r.billNo).map((r) => r.clientId));
      const failed = Object.fromEntries(results.filter((r) => r.error).map((r) => [r.clientId, r.error]));
      setQueueSaved((q) => q.filter((b) => !saved.has(b.clientId)).map((b) => (failed[b.clientId] ? { ...b, error: failed[b.clientId] } : b)));
    } catch (err) {
      const status = err.response?.status;
      if (!status || status >= 500 || status === 401 || status === 429) return; // no internet, or the server is busy: try again later
      const refused = apiMessage(err, 'The server did not accept it.');
      const ids = new Set(waiting.map((b) => b.clientId));
      setQueueSaved((q) => q.map((b) => (ids.has(b.clientId) ? { ...b, error: refused } : b)));
    } finally {
      syncing.current = false;
    }
  }

  useEffect(() => {
    refreshMenu(cache?.tableId);
    sync();
    const goOnline = () => {
      setOnline(true);
      sync();
      refreshMenu(load(cacheKey, null)?.tableId);
    };
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    const timer = setInterval(() => sync(), 30000); // in case the "online" signal is missed
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Shown while no menu is saved on this device yet.
  const menuNote = !online ? 'Open this screen once with internet, so the menu is saved on this device.' : noMenu ? <Problem onRetry={refreshMenu} style={{ margin: 0 }}>Could not load the menu.</Problem> : 'Loading the menu…';
  const menu = useHappyMenu(cache?.menu);
  const table = place && cache?.tables.find((t) => t._id === place);

  function addLine(item, choice = {}) {
    const variant = item.variants?.length ? item.variants.find((v) => v.name === choice.variant) : null;
    const addons = (item.addons || []).filter((a) => (choice.addons || []).includes(a.name));
    const price = (variant ? variant.price : item.price) + addons.reduce((s, a) => s + a.price, 0);
    const name = dishName(item) + (variant ? ` (${variant.name})` : '') + (addons.length ? ` + ${addons.map((a) => a.name).join(', ')}` : '');
    const key = [item._id, variant?.name, ...addons.map((a) => a.name)].join('|');
    setLines((ls) =>
      ls.some((l) => l.key === key)
        ? ls.map((l) => (l.key === key ? { ...l, price, quantity: l.quantity + 1 } : l))
        : [...ls, { key, menuItem: item._id, variant: variant?.name, addons: addons.map((a) => a.name), name, price, quantity: 1 }]
    );
  }
  const changeQty = (key, d) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, quantity: l.quantity + d } : l)).filter((l) => l.quantity > 0));

  const total = lines.reduce((s, l) => s + l.price * l.quantity, 0);
  const value = Number(disc.value) || 0;
  const off = discountOff(disc, total);
  const wrong = discountProblem(disc, total);

  async function makeBill() {
    if (making.current) return;
    if (!table) return setError('First pick Takeaway or a table.');
    if (!lines.length) return;
    setError(wrong);
    if (wrong) return;
    const limit = user?.restaurant?.discountLimit ?? 50;
    if (off > (total * limit) / 100 + 0.005 && !navigator.onLine) return setError(`A discount above ${limit}% needs internet, so the admin can approve it.`);
    const entry = {
      clientId: newId(),
      tableId: table._id,
      items: lines.map(({ menuItem, quantity, variant, addons }) => ({ menuItem, quantity, variant, addons })),
      discount: value > 0 ? { type: disc.type, value } : undefined,
      madeAt: new Date().toISOString(),
      offlineNo: nextOfflineNo(),
      payMode,
      guests: guestCount(guests),
      printedTotal: total - off,
      lines: lines.map(({ name, price, quantity }) => ({ name, price, quantity })),
      tableNumber: table.tableNumber,
      area: table.area,
    };
    // Straight to the server. Only when the network fails the bill is kept on this device and sent later.
    saveDraft(draftKey, { lines: [] }); // now, not after the upload: leaving this screen meanwhile must not bring a paid bill back
    making.current = true;
    let saved;
    let why = '';
    try {
      if (navigator.onLine) {
        const send = (askOpen) => orderService.uploadOfflineBills([{ ...entry, askOpen }], { timeout: 30000, about: discountAbout(isTakeaway(table) ? 'Takeaway' : `Table ${table.tableNumber}`, off, total) }).then(({ results }) => results[0]);
        let r = await send(separate.current !== table._id);
        if (r?.openBill !== undefined) {
          if (!(await askSeparate(table, r.openBill))) throw KEEP;
          r = await send(false);
        }
        if (r?.billNo) saved = r;
        else why = r?.error || 'The server did not accept this bill.';
      }
    } catch (err) {
      if (err === KEEP) why = 'No bill was made. The table has an open bill.';
      else if (!noAnswer(err)) why = apiMessage(err, 'The server could not save this bill. Please try again.');
    }
    making.current = false;
    if (why) {
      saveDraft(draftKey, { lines, disc, guests, place }); // refused or cancelled, no bill: the dishes stay on the screen
      return setError(why);
    }
    if (!saved) setQueueSaved((q) => [...q, entry]);
    const info = cache.info || {};
    // What the server saved, or without internet what was worked out here.
    setBill(saved?.bill || {
      restaurant: { name: info.restaurantName, address: info.address, gstin: info.gstin, fssai: info.fssai, logoUrl: info.logoUrl },
      billNo: saved?.billNo || entry.offlineNo,
      date: entry.madeAt,
      tableNumber: table.tableNumber,
      area: table.area,
      items: entry.lines,
      totalAmount: total,
      discount: off,
      payable: total - off,
      gstPercent: info.gstPercent,
      payMode,
    });
    setLines([]);
    setPlace('');
    separate.current = '';
    setGuests('');
    setDisc({ type: 'amount', value: '' });
  }

  const waiting = queue.filter((b) => !b.error);
  const failed = queue.filter((b) => b.error);
  const q = search.trim().toLowerCase();
  const dishes = (menu || []).filter((m) => !q || m.name.toLowerCase().includes(q) || (m.nameHi || '').includes(q));
  // Asked when the table is picked, and again by the server if the guests ordered meanwhile.
  async function askSeparate(t, amount) {
    const yes = await askBox({
      title: `Table ${t.tableNumber} has an open bill`,
      text: `The guests there still have to pay ${formatCurrency(amount)}. This will be a separate bill. To add dishes to their bill, open the table in Tables.`,
      ok: 'Make separate bill',
      no: 'Go back',
    });
    if (yes) separate.current = t._id;
    return Boolean(yes);
  }
  async function pickTable(tableId) {
    const t = cache.tables.find((x) => x._id === tableId);
    if (!t) return;
    if (!isTakeaway(t) && navigator.onLine) {
      // No answer: go on, the server looks again when the bill is made.
      const tab = await orderService.getFloor().then(({ tabs }) => tabs.find((x) => x.table._id === tableId)).catch(() => null);
      if (tab && !(await askSeparate(t, tab.orders.reduce((s, o) => s + o.totalAmount, 0)))) return;
    }
    setError('');
    setPlace(tableId);
    const next = { ...cache, tableId };
    setCache(next);
    save(cacheKey, next);
    setLines([]);
    refreshMenu(tableId);
  }
  const tapDish = (m) => (!table ? setError('First pick Takeaway or a table.') : m.variants?.length || m.addons?.length ? setPicking(m) : addLine(m));
  function retryFailed(id) {
    setQueueSaved((q) => q.map((b) => (b.clientId === id ? { ...b, error: undefined } : b)));
    sync(queue.find((b) => b.clientId === id));
  }
  const removeFailed = (id) => setQueueSaved((qq) => qq.filter((x) => x.clientId !== id));
  const box = { background: '#fff', border: '1px solid var(--soft, #F3F4F6)', borderRadius: 16, padding: 16 };

  const popups = (
    <>
      {picking && (
        <OptionPicker
          item={picking}
          buttonLabel="Add to bill"
          onClose={() => setPicking(null)}
          onAdd={(item, choice) => {
            addLine(item, choice);
            setPicking(null);
          }}
        />
      )}

      {bill && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(43,36,32,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div style={{ background: '#fff', borderRadius: 16, padding: 20, width: 340, maxHeight: '90vh', overflowY: 'auto' }}>
            <BillPrint bill={bill} auto />
            <SendBill bill={bill} />
            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              <div onClick={() => printBill()} style={{ flex: 1, textAlign: 'center', padding: 12, borderRadius: 10, background: 'var(--text, #111111)', color: '#fff', fontWeight: 800, fontSize: 'var(--fs-13-5, 13.5px)', cursor: 'pointer' }}>
                Print bill
              </div>
              <div onClick={() => setBill(null)} style={{ flex: 1, textAlign: 'center', padding: 12, borderRadius: 10, border: '1px solid var(--border, #E5E7EB)', color: 'var(--muted, #6B7280)', fontWeight: 700, fontSize: 'var(--fs-13-5, 13.5px)', cursor: 'pointer' }}>
                Done
              </div>
            </div>
            <PrinterLink />
          </div>
        </div>
      )}
    </>
  );

  if (isNew)
    return (
      <>
        <QuickBillTmc {...{ cache, table, dishes, lines, search, setSearch, changeQty, disc, setDisc, total, off, payMode, setPayMode, guests, setGuests, online, waiting, menuNote, failed, error }} onTable={pickTable} onDish={tapDish} onRetry={retryFailed} onRemove={removeFailed} onPaid={makeBill} />
        {popups}
      </>
    );

  return (
    <div style={{ maxWidth: inAdmin ? 'none' : 1100, margin: '0 auto', padding: inAdmin ? 0 : '24px 20px 40px', fontFamily: 'var(--font, Inter), system-ui, sans-serif', color: 'var(--text, #111111)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <div>
          <div style={{ fontFamily: 'var(--font-head, Inter), system-ui, sans-serif', fontWeight: 'var(--head-weight, 800)', fontSize: 26 }}>{inAdmin ? 'Bills' : 'Quick bill'}</div>
          <div style={{ fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)' }}>Works without internet. Bills upload by themselves when it is back.</div>
        </div>
        <div style={{ fontSize: 'var(--fs-13, 13px)', fontWeight: 700, padding: '6px 12px', borderRadius: 999, background: online ? 'var(--green-bg, #E6F4EA)' : '#FDE8E1', color: online ? 'var(--green, #1E7B3A)' : 'var(--accent-dark, #B91C1C)' }}>
          {online ? '● Online' : '● No internet'} ·{' '}
          {waiting.length ? `${waiting.length} bill${waiting.length > 1 ? 's' : ''} waiting to upload` : '✓ All bills uploaded'}
        </div>
      </div>

      {failed.length > 0 && (
        <div style={{ ...box, borderColor: '#F3C1B0', background: '#FDF3EF', marginBottom: 14, fontSize: 'var(--fs-13, 13px)' }}>
          <b>These bills could not be uploaded.</b> Note them down, then remove them.
          {failed.map((b) => (
            <div key={b.clientId} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 8 }}>
              <span>
                {b.offlineNo} · {b.lines.map((l) => `${l.quantity}× ${l.name}`).join(', ')} — <i>{b.error}</i>
              </span>
              <span onClick={() => retryFailed(b.clientId)} style={{ fontWeight: 700, cursor: 'pointer' }}>
                Try again
              </span>
              <span onClick={() => removeFailed(b.clientId)} style={{ color: 'var(--accent-dark, #B91C1C)', fontWeight: 700, cursor: 'pointer' }}>
                Remove
              </span>
            </div>
          ))}
        </div>
      )}

      {!cache ? (
        <div style={box}>{menuNote}</div>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
          <div style={{ ...box, flex: '1 1 420px', minWidth: 0 }}>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <input aria-label="Search dish" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search dish" style={{ flex: 1, minWidth: 0, padding: '9px 12px', borderRadius: 10, border: '1px solid var(--border, #E5E7EB)', fontSize: 'var(--fs-14, 14px)' }} />
              <select
                value={place}
                onChange={(e) => pickTable(e.target.value)}
                title="Bill on this table"
                style={{ padding: '8px', borderRadius: 10, border: '1px solid var(--border, #E5E7EB)', fontSize: 'var(--fs-13, 13px)' }}
              >
                <option value="" disabled>Pick Takeaway or a table</option>
                {cache.tables.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t._id === TAKEAWAY ? '' : `Table ${t.tableNumber}`}
                    {t.area ? ` ${t.area}` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8, maxHeight: '65vh', overflowY: 'auto' }}>
              {dishes.map((m) => (
                <div
                  key={m._id}
                  onClick={() => tapDish(m)}
                  style={{ border: '1px solid var(--soft, #F3F4F6)', borderRadius: 12, padding: '10px 12px', cursor: 'pointer', background: '#FFFFFF' }}
                >
                  <div style={{ fontSize: 'var(--fs-13-5, 13.5px)', fontWeight: 700 }}>{m.name}</div>
                  <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', color: 'var(--muted, #6B7280)' }}>
                    {m.variants?.length ? m.variants.map((v) => `${v.name} ${formatCurrency(v.price)}`).join(' · ') : formatCurrency(m.price)}
                    <OldPrice item={m} />
                  </div>
                </div>
              ))}
            </div>
            <div style={{ fontSize: 'var(--fs-11-5, 11.5px)', color: 'var(--faint, #9CA3AF)', marginTop: 10 }}>Menu saved {new Date(cache.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</div>
          </div>

          <div style={{ ...box, flex: '1 1 300px', maxWidth: 420 }}>
            <div style={{ fontWeight: 800, fontSize: 'var(--fs-15, 15px)', marginBottom: 8 }}>
              Bill{table?.tableNumber != null ? ` · Table ${table.tableNumber}` : ''}
              {table?.area ? ` · ${table.area}` : ''}
            </div>
            {!lines.length && <div style={{ fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)', padding: '8px 0' }}>Tap dishes to add them.</div>}
            {lines.map((l) => (
              <div key={l.key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--fs-13-5, 13.5px)', padding: '5px 0' }}>
                <span style={{ flex: 1 }}>{l.name}</span>
                <span onClick={() => changeQty(l.key, -1)} style={{ cursor: 'pointer', padding: '0 6px', fontWeight: 800 }}>−</span>
                <span>{l.quantity}</span>
                <span onClick={() => changeQty(l.key, 1)} style={{ cursor: 'pointer', padding: '0 6px', fontWeight: 800 }}>+</span>
                <span style={{ width: 70, textAlign: 'right' }}>{formatCurrency(l.price * l.quantity)}</span>
              </div>
            ))}
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '12px 0 10px', fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)' }}>
              <span style={{ flex: 1 }}>Discount</span>
              <input aria-label="Discount" type="number" min="0" step="any" value={disc.value} placeholder="0" onChange={(e) => setDisc({ ...disc, value: e.target.value })} style={{ width: 70, padding: '6px 8px', borderRadius: 8, border: '1px solid var(--border, #E5E7EB)', fontSize: 'var(--fs-13, 13px)' }} />
              <select aria-label="Discount in ₹ or %" value={disc.type} onChange={(e) => setDisc({ ...disc, type: e.target.value })} style={{ padding: '6px 4px', borderRadius: 8, border: '1px solid var(--border, #E5E7EB)', fontSize: 'var(--fs-13, 13px)' }}>
                <option value="amount">₹</option>
                <option value="percent">%</option>
              </select>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 16, borderTop: '1px solid var(--soft, #F3F4F6)', paddingTop: 10, marginBottom: 12 }}>
              <span>{off > 0 ? `Total (${formatCurrency(total)} − ${formatCurrency(off)})` : 'Total'}</span>
              <span>{formatCurrency(total - off)}</span>
            </div>
            <div style={{ marginBottom: 10, fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)' }}><Guests value={guests} onChange={setGuests} /></div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
              {PAY_MODES.map(([mode, label]) => (
                <div
                  key={mode}
                  onClick={() => setPayMode(mode)}
                  style={{ flex: 1, textAlign: 'center', padding: 9, borderRadius: 10, fontSize: 'var(--fs-13, 13px)', fontWeight: 700, cursor: 'pointer', border: `1.5px solid ${payMode === mode ? 'var(--green, #15803D)' : 'var(--border, #E5E7EB)'}`, background: payMode === mode ? 'var(--green-bg, #E6F4EA)' : '#fff', color: payMode === mode ? 'var(--green, #1E7B3A)' : 'var(--muted, #6B7280)' }}
                >
                  {label}
                </div>
              ))}
            </div>
            <div
              onClick={makeBill}
              style={{ textAlign: 'center', padding: 13, borderRadius: 12, background: lines.length ? 'var(--text, #111111)' : 'var(--border-strong, #D1D5DB)', color: '#fff', fontWeight: 800, fontSize: 'var(--fs-14, 14px)', cursor: lines.length ? 'pointer' : 'default' }}
            >
              Paid · Make bill
            </div>
            {error && <div style={{ marginTop: 10, fontSize: 'var(--fs-13, 13px)', color: 'var(--accent-dark, #B91C1C)', fontWeight: 600 }}>{error}</div>}
          </div>
        </div>
      )}

      {popups}
    </div>
  );
}
