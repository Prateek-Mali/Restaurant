import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { billList, newId, orderList, discountAbout, remember, seen, sendBill } from '../../utils/offlineOrders';
import { CustomerPhone, isPhone } from '../../components/chef/CustomerPhone';
import { CashChange } from '../../components/chef/CashChange';
import { askBox } from '../../utils/askBox';
import { say } from '../../utils/say';
import { Guests, guestCount } from '../../components/chef/Guests';
import { SplitBill } from '../../components/chef/SplitBill';
import { ServerNote } from '../../components/chef/ServerNote';
import { useSocket } from '../../hooks/useSocket';
import orderService from '../../services/orderService';
import { halfTaxOf, rateOf } from '../../utils/gst';
import { formatCurrency } from '../../utils/formatCurrency';
import { PAY_MODES, discountOff, discountProblem } from '../../utils/payment';
import { getElapsedMinutes, formatElapsedLabel } from '../../utils/formatElapsedTime';
import { BillPrint, PrinterLink } from '../../components/BillPrint';
import { useAction } from '../../hooks/useAction';
import { autoPrint, printBill } from '../../utils/printBill';
import { orderName, printKots } from '../../utils/printKot';
import { SendBill } from '../../components/SendBill';
import tableService from '../../services/tableService';
import { useIsNew } from '../../hooks/useLook';
import { TmcIcon } from '../../components/tmc/TmcIcon';
import { D } from '../../components/tmc/Customer';
import { StaffButton, TableBadge, MessageCard } from '../../components/tmc/Staff';
import { ErrorLine, Fold } from '../../components/tmc/Admin';
import { apiMessage } from '../../utils/apiMessage';

const NO_DISCOUNT = { type: 'amount', value: '' };

// The server's open bills, plus orders still waiting on this device, minus what this device already took payment for.
function withThisDevice(tabs, rid) {
  const paid = new Set(billList.all(rid).flatMap((b) => [...b.body.orderIds, ...b.body.clientIds]));
  const next = tabs.map((t) => ({ ...t, orders: t.orders.filter((o) => !paid.has(o._id) && !paid.has(o.clientId)) }));
  const have = new Set(tabs.flatMap((t) => t.orders.map((o) => o.clientId)));
  const tables = seen(rid).tables;
  for (const o of orderList.all(rid)) {
    const table = tables.find((t) => t.tableId === o.tableId);
    if (!table || !o.bill || o.error || paid.has(o.clientId) || have.has(o.clientId)) continue;
    const order = { _id: o.clientId, waiting: true, createdAt: o.madeAt, items: o.bill, totalAmount: o.bill.reduce((s, i) => s + i.price * i.quantity, 0) };
    const tab = next.find((t) => t.table._id === table._id);
    if (tab) tab.orders.push(order);
    else next.push({ table, orders: [order] });
  }
  return next.filter((t) => t.orders.length);
}

// Same dish on several orders shown once: name → { q: how many, a: ₹ }.
function linesOf(orders) {
  const lines = new Map();
  for (const it of orders.flatMap((o) => o.items)) {
    const { q, a } = lines.get(it.name) || { q: 0, a: 0 };
    lines.set(it.name, { q: q + it.quantity, a: a + it.price * it.quantity });
  }
  return lines;
}

// Orders the kitchen still needs a ticket for: confirmed and not cooked yet.
const forKitchen = (orders) => orders.filter((o) => o.acceptedAt && ['placed', 'preparing'].includes(o.status));

// only: a table's id. Then it is the Bill side of that table's screen (OrderPad): just its bill, no page heading.
// onDue gets what that table still has to pay, onPaid is called after its last bill.
export function Payments({ only, onDue, onPaid }) {
  const socket = useSocket();
  const { user } = useAuth();
  const rid = user.restaurant.id;
  const waiter = user.role === 'waiter'; // takes the money, but gives no discount and sees no mobile numbers (the server checks too)
  const [loaded, setTabs] = useState([]); // open bills as the server last gave them
  const [, redraw] = useState(0);
  const tabs = withThisDevice(loaded, rid).filter((t) => !only || t.table.tableId === only);
  const due = tabs.reduce((s, t) => s + t.orders.reduce((n, o) => n + o.totalAmount, 0), 0);
  useEffect(() => { onDue?.(due); }, [due]); // eslint-disable-line react-hooks/exhaustive-deps
  const { info } = seen(rid);
  const rate = info ? rateOf(info) : 0; // not known yet: no GST line
  const [loading, setLoading] = useState(true);
  const [confirmingTableId, setConfirmingTableId] = useState(null);
  const [checkingOutId, setCheckingOutId] = useState(null);
  const [skipped, setSkipped] = useState({}); // order ids NOT in this bill (split bill)
  const [disc, setDisc] = useState({}); // table id → { type: 'amount' | 'percent', value }
  const [guests, setGuests] = useState({}); // table id → how many people, as typed
  const [phones, setPhones] = useState({}); // table id → the customer's number, as typed
  const [splitting, setSplitting] = useState(null); // table id whose split box is open
  const [bill, setBill] = useState(null); // last settled bill, shown for printing
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const isNew = useIsNew();
  const [mode, setMode] = useState({}); // TMC look: table id → chosen pay mode

  function loadTabs() {
    return orderService
      .getOpenTabs()
      .then((list) => {
        setTabs(list);
        setOffline(false);
        remember(rid, { tabs: Object.fromEntries(list.map(({ guestPhone, ...t }) => [t.table._id, t])), tabsAt: Date.now() });
      })
      .catch(() => {
        setOffline(true);
        setTabs((now) => (now.length ? now : Object.values(seen(rid).tabs))); // opened without internet: the last picture
      });
  }

  useEffect(() => {
    loadTabs().finally(() => setLoading(false));
    // Name, address and GST number for a bill printed without internet.
    tableService
      .getAllTables()
      .then((t) => t[0] && tableService.resolveTable(t[0].tableId))
      .then((i) => {
        if (!i) return;
        remember(rid, { info: { name: i.restaurantName, address: i.address, gstin: i.gstin, gstPercent: i.gstPercent, fssai: i.fssai, logoUrl: i.logoUrl } });
        redraw((n) => n + 1); // the GST line
      })
      .catch(() => {});
    // An order or bill of this device was saved or sent: show the change.
    const changed = () => {
      redraw((n) => n + 1);
      if (navigator.onLine) loadTabs();
    };
    window.addEventListener('owQueue', changed);
    return () => window.removeEventListener('owQueue', changed);
  }, []);

  useEffect(() => {
    // Safety net, same reasoning as the Kitchen Display: self-heal if a socket event is missed.
    const resync = setInterval(loadTabs, 15000);
    return () => clearInterval(resync);
  }, []);

  useEffect(() => {
    if (!socket) return;

    function joinKitchen() {
      socket.emit('join_kitchen', localStorage.getItem('token'));
      loadTabs();
    }

    joinKitchen();
    socket.on('connect', joinKitchen);
    const events = ['new_order', 'order_status_updated', 'payment_updated'];
    events.forEach((name) => socket.on(name, loadTabs));

    return () => {
      socket.off('connect', joinKitchen);
      events.forEach((name) => socket.off(name, loadTabs));
    };
  }, [socket]);

  // Move all of this table's open orders to another table (customers moved, or tables joined).
  async function handleMove(tab) {
    const typed = await askBox({ title: 'Change or join table', text: `All open orders of Table ${tab.table.tableNumber} go to another table. If that table has a bill too, both become one bill.`, ok: 'Move', fields: [{ label: 'To table number', input: { type: 'number', min: '1', step: '1', inputMode: 'numeric', required: true } }] });
    if (!typed) return;
    const [n] = typed;
    setError('');
    try {
      const target = (await tableService.getAllTables()).find((t) => String(t.tableNumber) === n.trim());
      if (!target) return setError(`There is no Table ${n.trim()}. Check the number and try again.`);
      await orderService.moveTable(tab.table._id, target._id);
      say(`Table ${tab.table.tableNumber} is now on Table ${n.trim()}`);
      loadTabs();
    } catch (err) {
      setError(apiMessage(err, 'Could not move the orders. Check the internet and try again.'));
    }
  }

  // What this bill covers: the ticked orders, minus the discount.
  function billFor(tab) {
    return sumFor(tab, tab.orders.length > 1 ? tab.orders.filter((o) => !skipped[o._id]) : tab.orders);
  }
  function sumFor(tab, orders) {
    const total = orders.reduce((s, o) => s + o.totalAmount, 0);
    const d = disc[tab.table._id] || NO_DISCOUNT;
    const value = Number(d.value) || 0;
    const off = discountOff(d, total);
    return { orders, d, total, off, wrong: discountProblem(d, total), payable: total - off, discount: value > 0 ? { type: d.type, value } : undefined };
  }

  const setD = (tab, patch) => setDisc((p) => ({ ...p, [tab.table._id]: { ...billFor(tab).d, ...patch } }));
  const skip = (id) => setSkipped((p) => ({ ...p, [id]: !p[id] })); // untick or tick an order of a split bill

  const phoneOf = (tab) => phones[tab.table._id] ?? tab.guestPhone ?? '';
  // Checked before paying: a bill can't be changed later.
  function phoneWrong(tab) {
    const wrong = phoneOf(tab) !== '' && !isPhone(phoneOf(tab));
    if (wrong) setError(`Table ${tab.table.tableNumber}: the mobile number needs 10 digits. Correct it, or leave it empty.`);
    return wrong;
  }
  const customer = (tab, b) => !waiter && (
    <CustomerPhone
      value={phoneOf(tab)}
      onChange={(v) => { setError(''); setPhones((p) => ({ ...p, [tab.table._id]: v })); }}
      used={b.off > 0}
      onReward={(amount) => setD(tab, { type: 'amount', value: String(Math.min(amount, b.total)) })}
    />
  );

  // Friends pay for their own dishes. Straight to the server, never saved for later: only it can tell that
  // another device did not take money for the same dish.
  async function payDishes(tab, { orders, payments, dishes }) {
    const id = tab.table._id;
    const { discount, wrong, off, total } = sumFor(tab, orders);
    if (wrong) return setError(wrong);
    if (phoneWrong(tab)) return undefined;
    setCheckingOutId(id);
    setError('');
    try {
      const { bill: paid } = await orderService.checkoutTable(id, { orderIds: dishes.map((d) => d.id), dishes, discount, payMode: 'mixed', payments, guests: guestCount(guests[id]), guestPhone: phones[id], clientId: newId() }, { timeout: 30000, about: discountAbout(`Table ${tab.table.tableNumber}`, off, total) });
      setBill(paid);
      if (discount?.type === 'amount') setDisc((p) => ({ ...p, [id]: undefined })); // ₹ off is given once, a % stays for the next friend
      setGuests((p) => ({ ...p, [id]: undefined })); // counted on the first bill only
      setPhones((p) => ({ ...p, [id]: undefined }));
      setSplitting(null);
    } catch (err) {
      setError(err.response ? apiMessage(err, 'Could not save this bill. Try again.') : "Can't reach the server, so this may or may not be saved. Check which dishes are still open here before you try again.");
    } finally {
      setCheckingOutId(null);
      loadTabs();
    }
  }

  async function handleCheckout(tab, payMode, payments) {
    const tableMongoId = tab.table._id;
    const { orders, discount, total, off, payable, wrong } = billFor(tab);
    // Checked here too: without internet the server can't say no in time.
    if (wrong) return setError(wrong);
    const limit = user.restaurant.discountLimit ?? 50;
    if (off > (total * limit) / 100 + 0.005 && (offline || !navigator.onLine)) return setError(`A discount above ${limit}% needs internet, so the admin can approve it.`);
    if (phoneWrong(tab)) return undefined;
    setCheckingOutId(tableMongoId);
    setError('');
    try {
      const print = { restaurant: seen(rid).info || { name: user.restaurant.name }, tableNumber: tab.table.tableNumber, area: tab.table.area, items: orders.flatMap((o) => o.items), totalAmount: total, discount: off, payable, gstPercent: rate, payMode, payments, guestPhone: phoneOf(tab) || undefined, orderedAt: new Date(Math.min(...orders.map((o) => new Date(o.offlineAt || o.createdAt)))) };
      const { sent, refused, offline: paper } = await sendBill(rid, { table: tab.table, orders, payable, discount, payMode, payments, guests: guestCount(guests[tableMongoId]), guestPhone: phones[tableMongoId], print, about: discountAbout(`Table ${tab.table.tableNumber}`, off, total) });
      if (refused) {
        setError(refused);
        loadTabs();
        return;
      }
      setBill(sent ? sent.bill : paper);
      setSplitting(null);
      setDisc((p) => ({ ...p, [tableMongoId]: undefined }));
      setGuests((p) => ({ ...p, [tableMongoId]: undefined }));
      setPhones((p) => ({ ...p, [tableMongoId]: undefined }));
      setSkipped({}); // orders left open start ticked again
      setMode((p) => ({ ...p, [tableMongoId]: undefined }));
      if (sent?.stillUnpaid) loadTabs();
      else if (sent) setTabs((prev) => prev.filter((t) => t.table._id !== tableMongoId));
    } catch {
      setError('Could not save this bill on this device. Please try again.');
    } finally {
      setCheckingOutId(null);
      setConfirmingTableId(null);
    }
  }

  const at = seen(rid).tabsAt;
  const note = `Can't reach the server. You can still take payment: bills are saved on this device and upload by themselves.${at ? ` These bills are from ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : ''} Newer orders on other phones don't show here, so ask the waiter first.`;

  // A waiter's phone has no printer: the bill comes out at the counter.
  const atCounter = waiter && !autoPrint.on();
  const counter = useAction();
  const [printedNo, setPrintedNo] = useState(null);
  const print = () => (atCounter ? counter.run(async () => { await orderService.printAtCounter(bill.billNo); setPrintedNo(bill.billNo); }, 'Could not print at the counter.') : printBill());
  const printText = counter.busy() ? 'Printing…' : 'Print bill';
  const oldBtn = { flex: 1, textAlign: 'center', padding: 12, borderRadius: 10, fontSize: 13.5, cursor: 'pointer' };
  const closeBill = () => {
    setBill(null);
    if (only && !tabs.length) onPaid();
  };
  const billModal = bill && (
    <div style={{ position: 'fixed', inset: 0, background: isNew ? 'rgba(27,26,23,0.55)' : 'rgba(43,36,32,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
      <div style={{ background: '#fff', borderRadius: isNew ? 18 : 16, padding: 20, width: 340, maxHeight: '90vh', overflowY: 'auto' }}>
        <BillPrint bill={bill} auto />
        <SendBill bill={bill} />
        <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
          {isNew ? (
            <>
              <StaffButton icon="print" onClick={print} style={{ flex: 1 }}>{printText}</StaffButton>
              <StaffButton kind="second" onClick={closeBill} style={{ flex: 1 }}>Done</StaffButton>
            </>
          ) : (
            <>
              <div onClick={print} style={{ ...oldBtn, background: 'var(--text, #111111)', color: '#fff', fontWeight: 800 }}>{printText}</div>
              <div onClick={closeBill} style={{ ...oldBtn, border: '1px solid var(--border, #E5E7EB)', color: 'var(--muted, #6B7280)', fontWeight: 700 }}>Done</div>
            </>
          )}
        </div>
        <PrinterLink />
        {atCounter && printedNo === bill.billNo && !counter.busy() && <div role="status" style={{ marginTop: 12, textAlign: 'center', fontWeight: 700, color: '#1E6B41' }}>Sent to the counter printer</div>}
        {counter.problem}
      </div>
    </div>
  );

  const splitTab = splitting && tabs.find((t) => t.table._id === splitting);
  const splitModal = splitTab && (
    <SplitBill
      tab={splitTab}
      orders={billFor(splitTab).orders}
      billOf={(orders) => sumFor(splitTab, orders)}
      needsInternet={offline || splitTab.orders.some((o) => o.waiting)}
      busy={checkingOutId === splitting}
      error={error}
      onPay={(p) => (p.dishes ? payDishes(splitTab, p) : (p.payments.length > 1 ? handleCheckout(splitTab, 'mixed', p.payments) : handleCheckout(splitTab, p.payments[0].mode)))}
      onClose={() => { setSplitting(null); setError(''); }}
    />
  );
  const openSplit = (tab) => { setError(''); setSplitting(tab.table._id); };

  if (isNew) {
    const row = { display: 'flex', justifyContent: 'space-between', gap: 10 };
    return (
      <div style={{ padding: only ? 0 : '20px clamp(14px, 4vw, 24px) 28px', maxWidth: only ? 520 : undefined, boxSizing: 'border-box', color: D.ink }}>
        <ServerNote show={offline}>{note}</ServerNote>
        {!only && <h1 style={{ margin: 0, fontWeight: 700, letterSpacing: '-.01em', fontSize: 30 }}>Payments</h1>}
        {!only && <div style={{ color: D.mut, marginBottom: 18 }}>
          {tabs.length ? `${tabs.length} ${tabs.length === 1 ? 'table' : 'tables'} still to pay, ${formatCurrency(due)} open` : 'Every table is paid'}
        </div>}
        {loading ? (
          <div style={{ color: D.mut }}>Loading open bills…</div>
        ) : tabs.length === 0 ? (
          <MessageCard icon="payments" title={only ? 'Nothing to pay' : 'No open bills'} text={only ? 'This table has no open order. Take one on the Order side.' : 'When a table orders, its bill shows here.'} />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(340px, 100%), 1fr))', gap: 16, alignItems: 'start' }}>
            {tabs.map((tab) => {
              const id = tab.table._id;
              const b = billFor(tab);
              const busy = checkingOutId === id;
              const gst = 2 * halfTaxOf(b.payable, rate);
              return (
                <div key={id} style={{ background: '#FFFFFF', border: `1px solid ${D.line}`, borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <TableBadge label={`T${tab.table.tableNumber}`} status="served" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 19 }}>Table {tab.table.tableNumber}{tab.table.area ? `, ${tab.table.area}` : ''}</div>
                      <div style={{ color: D.mut }}>{tab.orders.length === 1 ? orderName(tab.orders[0]) : `${tab.orders.length} orders`}, {formatElapsedLabel(getElapsedMinutes(tab.orders[0].createdAt))}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ color: D.mut }}>To pay</div>
                      <strong style={{ fontSize: 24 }}>{formatCurrency(b.payable)}</strong>
                    </div>
                  </div>
                  <div style={{ borderTop: `1px solid ${D.line}`, paddingTop: 10 }}>
                    {tab.orders.length > 1 && tab.orders.map((o) => (
                      <label key={o._id} style={{ ...row, alignItems: 'center', minHeight: 40, cursor: 'pointer', opacity: skipped[o._id] ? 0.45 : 1 }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <input type="checkbox" checked={!skipped[o._id]} onChange={() => skip(o._id)} style={{ width: 22, height: 22, margin: 0 }} />
                          <b>{orderName(o)}</b>
                        </span>
                        <span>{formatCurrency(o.totalAmount)}</span>
                      </label>
                    ))}
                    {[...linesOf(b.orders)].map(([name, l]) => (
                      <div key={name} style={{ ...row, padding: '3px 0' }}><span>{l.q} × {name}</span><span>{formatCurrency(l.a)}</span></div>
                    ))}
                  </div>
                  {b.off > 0 && <div style={{ ...row, color: D.mut }}><span>Discount</span><span>−{formatCurrency(b.off)}</span></div>}
                  <div style={{ ...row, borderTop: `1px solid ${D.line}`, paddingTop: 10, fontWeight: 700, fontSize: 19 }}><span>Total</span><span>{formatCurrency(b.payable)}</span></div>
                  {b.wrong && <ErrorLine>{b.wrong}</ErrorLine>}
                  <div>
                    <div style={{ fontWeight: 600, marginBottom: 6 }}>How did the customer pay?</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                      {PAY_MODES.map(([m, label]) => (
                        <StaffButton key={m} kind={mode[id] === m ? 'main' : 'second'} icon={m} aria-pressed={mode[id] === m} onClick={() => setMode((p) => ({ ...p, [id]: m }))} style={{ padding: '0 6px' }}>{label}</StaffButton>
                      ))}
                    </div>
                  </div>
                  {mode[id] === 'cash' && <CashChange due={b.payable} />}
                  <StaffButton icon="yes" disabled={!mode[id] || busy || !b.orders.length || !!b.wrong} onClick={() => handleCheckout(tab, mode[id])} style={{ minHeight: 52, fontSize: 18, background: '#1E6B41' }}>
                    {busy ? 'Saving…' : 'Mark as paid'}
                  </StaffButton>
                  <Fold plain title="More options" start={Boolean(phoneOf(tab) || b.d.value)}>
                    {!waiter && (
                      <label style={{ ...row, alignItems: 'center' }}>Discount
                        <span style={{ display: 'flex', gap: 8 }}>
                          <input type="number" min="0" step="any" aria-label="Discount" value={b.d.value} placeholder="0" onChange={(e) => setD(tab, { value: e.target.value })} style={{ width: 90, boxSizing: 'border-box', height: 46 }} />
                          <select aria-label="Discount type" value={b.d.type} onChange={(e) => setD(tab, { type: e.target.value })} style={{ height: 46 }}>
                            <option value="amount">₹ off</option>
                            <option value="percent">% off</option>
                          </select>
                        </span>
                      </label>
                    )}
                    <Guests value={guests[id] || ''} onChange={(v) => setGuests((p) => ({ ...p, [id]: v }))} />
                    {customer(tab, b)}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <StaffButton kind="second" icon="move" onClick={() => handleMove(tab)} style={{ padding: '4px 8px', whiteSpace: 'normal' }}>Change or join table</StaffButton>
                      <StaffButton kind="second" disabled={busy || !b.orders.length} onClick={() => openSplit(tab)} style={{ padding: '0 8px' }}>Split bill</StaffButton>
                      {!waiter && <StaffButton kind="second" icon="print" disabled={!forKitchen(b.orders).length} onClick={() => printKots(forKitchen(b.orders), user.restaurant.name)} style={{ padding: '4px 8px', whiteSpace: 'normal' }}>Print kitchen slip</StaffButton>}
                    </div>
                    {rate > 0 && <div style={{ ...row, color: D.mut }}><span>GST {rate}% (included)</span><span>{formatCurrency(gst)}</span></div>}
                  </Fold>
                </div>
              );
            })}
          </div>
        )}
        {/* Stays in view: with many tables the end of the page is far away. */}
        {error && <div role="alert" style={{ position: 'sticky', bottom: 80, zIndex: 5, marginTop: 14, padding: '12px 16px', borderRadius: 14, border: '1px solid #A3341F', background: '#FFFFFF', color: '#A3341F', fontWeight: 600 }}>{error}</div>}
        {splitModal}
        {billModal}
      </div>
    );
  }

  return (
    <div style={only ? { maxWidth: 520 } : { background: 'var(--bg, #F7F7F7)', minHeight: 'calc(100vh - 60px)', padding: '28px 32px 40px', boxSizing: 'border-box' }}>
      {!only && <div style={{ fontFamily: 'var(--font-head, Inter), system-ui, sans-serif', fontWeight: 'var(--head-weight, 800)', fontSize: 26, color: 'var(--text, #111111)', marginBottom: 4 }}>
        Payments
      </div>}
      <ServerNote show={offline}>{note}</ServerNote>
      {!only && <div style={{ fontSize: 13, color: 'var(--muted, #6B7280)', marginBottom: 22 }}>
        Tables with an open bill — confirm here once a customer has paid (cash or otherwise)
      </div>}

      {loading ? (
        <div style={{ color: 'var(--muted, #6B7280)', fontSize: 14 }}>Loading open tabs…</div>
      ) : tabs.length === 0 ? (
        <div style={{ border: '1.5px dashed var(--border, #E5E7EB)', borderRadius: 14, padding: 32, textAlign: 'center', color: 'var(--muted, #6B7280)', fontSize: 13 }}>
          {only ? 'Nothing to pay. This table has no open order.' : 'No open bills right now — every table is settled up.'}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
          {tabs.map((tab) => {
            const confirming = confirmingTableId === tab.table._id;
            const b = billFor(tab);
            const checkingOut = checkingOutId === tab.table._id;

            return (
              <div key={tab.table._id} style={{ background: '#FFFFFF', border: '1px solid var(--border, #E5E7EB)', borderRadius: 16, padding: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 18, color: 'var(--text, #111111)' }}>
                    Table {tab.table.tableNumber}{tab.table.area ? ` · ${tab.table.area}` : ''}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted, #6B7280)', textAlign: 'right' }}>
                    Open {formatElapsedLabel(getElapsedMinutes(tab.orders[0].createdAt))}
                    <div onClick={() => handleMove(tab)} style={{ marginTop: 2, fontWeight: 700, color: 'var(--accent, #DC2626)', cursor: 'pointer', textDecoration: 'underline' }}>
                      Move / merge
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--faint, #9CA3AF)', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 6 }}>
                  {tab.orders.length} order{tab.orders.length === 1 ? '' : 's'}
                </div>

                {tab.orders.length > 1 ? (
                  // Split bill: untick the orders this customer is not paying for now.
                  <div style={{ marginBottom: 14 }}>
                    {tab.orders.map((o) => (
                      <label key={o._id} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, color: 'var(--text, #111111)', padding: '5px 0', cursor: 'pointer', opacity: skipped[o._id] ? 0.45 : 1 }}>
                        <input type="checkbox" checked={!skipped[o._id]} onChange={() => skip(o._id)} style={{ marginTop: 3 }} />
                        <span style={{ flex: 1 }}>
                          <b>{orderName(o)}:</b> {o.items.map((it) => `${it.quantity}× ${it.name}`).join(', ')}
                        </span>
                        <span>{formatCurrency(o.totalAmount)}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <div style={{ marginBottom: 14 }}>
                    {[...linesOf(tab.orders)].map(([name, l]) => (
                      <div key={name} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, color: 'var(--text, #111111)', padding: '4px 0' }}>
                        <span>{l.q}× {name}</span>
                      </div>
                    ))}
                  </div>
                )}

                {!waiter && <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 10, fontSize: 13, color: 'var(--muted, #6B7280)' }}>
                  <span style={{ flex: 1 }}>Discount</span>
                  <input aria-label="Discount" type="number" min="0" step="any" value={b.d.value} placeholder="0" onChange={(e) => setD(tab, { value: e.target.value })} style={{ width: 70, padding: '6px 8px', borderRadius: 8, border: '1px solid var(--border, #E5E7EB)', fontSize: 13 }} />
                  <select aria-label="Discount in ₹ or %" value={b.d.type} onChange={(e) => setD(tab, { type: e.target.value })} style={{ padding: '6px 4px', borderRadius: 8, border: '1px solid var(--border, #E5E7EB)', fontSize: 13 }}>
                    <option value="amount">₹</option>
                    <option value="percent">%</option>
                  </select>
                </div>}

                <div style={{ marginBottom: 10, fontSize: 13, color: 'var(--muted, #6B7280)' }}>
                  <Guests value={guests[tab.table._id] || ''} onChange={(v) => setGuests((p) => ({ ...p, [tab.table._id]: v }))} />
                  <div style={{ height: 8 }} />
                  {customer(tab, b)}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 16, color: 'var(--text, #111111)', padding: '10px 0', borderTop: '1px solid var(--border, #E5E7EB)', marginBottom: 12 }}>
                  <span>{b.off > 0 ? `Total (${formatCurrency(b.total)} − ${formatCurrency(b.off)})` : 'Total'}</span>
                  <span>{formatCurrency(b.payable)}</span>
                </div>

                {confirming ? (
                  <div>
                    <div style={{ fontSize: 12.5, color: 'var(--muted, #6B7280)', marginBottom: 6 }}>How did the customer pay?</div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {PAY_MODES.map(([mode, label]) => (
                        <div
                          key={mode}
                          onClick={() => !checkingOut && handleCheckout(tab, mode)}
                          style={{ flex: 1, textAlign: 'center', padding: 12, borderRadius: 10, background: checkingOut ? 'var(--border, #E5E7EB)' : 'var(--green, #15803D)', color: checkingOut ? 'var(--muted, #6B7280)' : '#fff', fontWeight: 800, fontSize: 13.5, cursor: checkingOut ? 'default' : 'pointer' }}
                        >
                          {checkingOut ? '…' : label}
                        </div>
                      ))}
                      <div
                        onClick={() => setConfirmingTableId(null)}
                        title="Cancel"
                        style={{ textAlign: 'center', padding: '12px 14px', borderRadius: 10, border: '1px solid var(--border, #E5E7EB)', color: 'var(--muted, #6B7280)', fontWeight: 700, fontSize: 13.5, cursor: 'pointer' }}
                      >
                        ✕
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={() => b.orders.length && setConfirmingTableId(tab.table._id)}
                    style={{ textAlign: 'center', padding: 13, borderRadius: 10, background: 'var(--text, #111111)', color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}
                  >
                    Mark as Paid
                  </div>
                )}
                <button type="button" disabled={checkingOut || !b.orders.length} onClick={() => openSplit(tab)} style={{ font: 'inherit', width: '100%', minHeight: 44, marginTop: 8, borderRadius: 10, border: '1px solid var(--border, #E5E7EB)', background: '#fff', color: 'var(--text, #111111)', fontWeight: 700, fontSize: 13.5, cursor: 'pointer' }}>Split bill</button>
              </div>
            );
          })}
        </div>
      )}

      {error && <div style={{ marginTop: 14, fontSize: 13, color: 'var(--accent-dark, #B91C1C)', fontWeight: 600 }}>{error}</div>}

      {splitModal}
      {billModal}
    </div>
  );
}
