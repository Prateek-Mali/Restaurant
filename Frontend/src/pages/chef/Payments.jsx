import { useEffect, useState } from 'react';
import { ServerNote } from '../../components/chef/ServerNote';
import { useSocket } from '../../hooks/useSocket';
import orderService from '../../services/orderService';
import { formatCurrency } from '../../utils/formatCurrency';
import { getElapsedMinutes, formatElapsedLabel } from '../../utils/formatElapsedTime';
import { BillPrint } from '../../components/BillPrint';
import tableService from '../../services/tableService';

export function Payments() {
  const socket = useSocket();
  const [tabs, setTabs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [confirmingTableId, setConfirmingTableId] = useState(null);
  const [checkingOutId, setCheckingOutId] = useState(null);
  const [skipped, setSkipped] = useState({}); // order ids NOT in this bill (split bill)
  const [disc, setDisc] = useState({}); // table id → { type: 'amount' | 'percent', value }
  const [bill, setBill] = useState(null); // last settled bill, shown for printing
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);

  function loadTabs() {
    return orderService
      .getOpenTabs()
      .then((list) => {
        setTabs(list);
        setOffline(false);
      })
      .catch(() => setOffline(true));
  }

  useEffect(() => {
    loadTabs().finally(() => setLoading(false));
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
    socket.on('new_order', loadTabs);
    socket.on('order_status_updated', loadTabs);
    socket.on('payment_updated', loadTabs);

    return () => {
      socket.off('connect', joinKitchen);
      socket.off('new_order', loadTabs);
      socket.off('order_status_updated', loadTabs);
      socket.off('payment_updated', loadTabs);
    };
  }, [socket]);

  // Move all of this table's open orders to another table (customers moved, or tables joined).
  async function handleMove(tab) {
    const n = window.prompt(`Move Table ${tab.table.tableNumber}'s orders to which table number?`);
    if (!n) return;
    setError('');
    try {
      const target = (await tableService.getAllTables()).find((t) => String(t.tableNumber) === n.trim());
      if (!target) return setError(`There is no Table ${n.trim()}`);
      await orderService.moveTable(tab.table._id, target._id);
      loadTabs();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not move the orders.');
    }
  }

  // What this bill covers: the ticked orders, minus the discount.
  function billFor(tab) {
    const orders = tab.orders.length > 1 ? tab.orders.filter((o) => !skipped[o._id]) : tab.orders;
    const total = orders.reduce((s, o) => s + o.totalAmount, 0);
    const d = disc[tab.table._id] || { type: 'amount', value: '' };
    const value = Number(d.value) || 0;
    const off = Math.min(total, Math.round((d.type === 'percent' ? (total * value) / 100 : value) * 100) / 100);
    return { orders, total, off, payable: total - off, discount: value > 0 ? { type: d.type, value } : undefined };
  }

  async function handleCheckout(tab, payMode) {
    const tableMongoId = tab.table._id;
    const { orders, discount } = billFor(tab);
    setCheckingOutId(tableMongoId);
    setError('');
    try {
      const result = await orderService.checkoutTable(tableMongoId, orders.map((o) => o._id), discount, payMode);
      setBill(result.bill);
      setDisc((p) => ({ ...p, [tableMongoId]: undefined }));
      setSkipped({}); // orders left open start ticked again
      if (result.stillUnpaid) loadTabs();
      else setTabs((prev) => prev.filter((t) => t.table._id !== tableMongoId));
    } catch (err) {
      setError(err.response?.data?.message || 'Could not settle this bill. Please try again.');
    } finally {
      setCheckingOutId(null);
      setConfirmingTableId(null);
    }
  }

  return (
    <div style={{ background: 'var(--bg, #F7F7F7)', minHeight: 'calc(100vh - 60px)', padding: '28px 32px 40px', boxSizing: 'border-box' }}>
      <div style={{ fontFamily: 'var(--font-head, Inter), system-ui, sans-serif', fontWeight: 'var(--head-weight, 800)', fontSize: 26, color: 'var(--text, #111111)', marginBottom: 4 }}>
        Payments
      </div>
      <ServerNote show={offline} />
      <div style={{ fontSize: 13, color: 'var(--muted, #6B7280)', marginBottom: 22 }}>
        Tables with an open bill — confirm here once a customer has paid (cash or otherwise)
      </div>

      {loading ? (
        <div style={{ color: 'var(--muted, #6B7280)', fontSize: 14 }}>Loading open tabs…</div>
      ) : tabs.length === 0 ? (
        <div style={{ border: '1.5px dashed var(--border, #E5E7EB)', borderRadius: 14, padding: 32, textAlign: 'center', color: 'var(--muted, #6B7280)', fontSize: 13 }}>
          No open bills right now — every table is settled up.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
          {tabs.map((tab) => {
            const itemCounts = new Map();
            for (const order of tab.orders) {
              for (const item of order.items) {
                itemCounts.set(item.name, (itemCounts.get(item.name) || 0) + item.quantity);
              }
            }
            const oldestOrder = tab.orders[0];
            const elapsedMin = getElapsedMinutes(oldestOrder.createdAt);
            const confirming = confirmingTableId === tab.table._id;
            const b = billFor(tab);
            const d = disc[tab.table._id] || { type: 'amount', value: '' };
            const setD = (patch) => setDisc((p) => ({ ...p, [tab.table._id]: { ...d, ...patch } }));
            const checkingOut = checkingOutId === tab.table._id;

            return (
              <div key={tab.table._id} style={{ background: '#FFFFFF', border: '1px solid var(--border, #E5E7EB)', borderRadius: 16, padding: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 18, color: 'var(--text, #111111)' }}>
                    Table {tab.table.tableNumber}{tab.table.area ? ` · ${tab.table.area}` : ''}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted, #6B7280)', textAlign: 'right' }}>
                    Open {formatElapsedLabel(elapsedMin)}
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
                    {tab.orders.map((o, i) => (
                      <label key={o._id} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, color: 'var(--text, #111111)', padding: '5px 0', cursor: 'pointer', opacity: skipped[o._id] ? 0.45 : 1 }}>
                        <input type="checkbox" checked={!skipped[o._id]} onChange={() => setSkipped((p) => ({ ...p, [o._id]: !p[o._id] }))} style={{ marginTop: 3 }} />
                        <span style={{ flex: 1 }}>
                          <b>Order {i + 1}:</b> {o.items.map((it) => `${it.quantity}× ${it.name}`).join(', ')}
                        </span>
                        <span>{formatCurrency(o.totalAmount)}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <div style={{ marginBottom: 14 }}>
                    {Array.from(itemCounts.entries()).map(([name, qty]) => (
                      <div key={name} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, color: 'var(--text, #111111)', padding: '4px 0' }}>
                        <span>{qty}× {name}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 10, fontSize: 13, color: 'var(--muted, #6B7280)' }}>
                  <span style={{ flex: 1 }}>Discount</span>
                  <input type="number" min="0" step="any" value={d.value} placeholder="0" onChange={(e) => setD({ value: e.target.value })} style={{ width: 70, padding: '6px 8px', borderRadius: 8, border: '1px solid var(--border, #E5E7EB)', fontSize: 13 }} />
                  <select value={d.type} onChange={(e) => setD({ type: e.target.value })} style={{ padding: '6px 4px', borderRadius: 8, border: '1px solid var(--border, #E5E7EB)', fontSize: 13 }}>
                    <option value="amount">₹</option>
                    <option value="percent">%</option>
                  </select>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 16, color: 'var(--text, #111111)', padding: '10px 0', borderTop: '1px solid var(--border, #E5E7EB)', marginBottom: 12 }}>
                  <span>{b.off > 0 ? `Total (${formatCurrency(b.total)} − ${formatCurrency(b.off)})` : 'Total'}</span>
                  <span>{formatCurrency(b.payable)}</span>
                </div>

                {confirming ? (
                  <div>
                    <div style={{ fontSize: 12.5, color: 'var(--muted, #6B7280)', marginBottom: 6 }}>How did the customer pay?</div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {[['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card']].map(([mode, label]) => (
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
              </div>
            );
          })}
        </div>
      )}

      {error && <div style={{ marginTop: 14, fontSize: 13, color: 'var(--accent-dark, #B91C1C)', fontWeight: 600 }}>{error}</div>}

      {bill && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(43,36,32,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <style>{'@media print { body * { visibility: hidden; } .bill-print, .bill-print * { visibility: visible; } .bill-print { position: absolute; left: 0; top: 0; width: 80mm; } }'}</style>
          <div style={{ background: '#fff', borderRadius: 16, padding: 20, width: 340, maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="bill-print">
              <BillPrint bill={bill} />
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              <div onClick={() => window.print()} style={{ flex: 1, textAlign: 'center', padding: 12, borderRadius: 10, background: 'var(--text, #111111)', color: '#fff', fontWeight: 800, fontSize: 13.5, cursor: 'pointer' }}>
                Print bill
              </div>
              <div onClick={() => setBill(null)} style={{ flex: 1, textAlign: 'center', padding: 12, borderRadius: 10, border: '1px solid var(--border, #E5E7EB)', color: 'var(--muted, #6B7280)', fontWeight: 700, fontSize: 13.5, cursor: 'pointer' }}>
                Done
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
