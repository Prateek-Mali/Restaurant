import { useEffect, useState } from 'react';
import ingredientService, { qtyText, isLow, whatsappLink } from '../../services/ingredientService';
import { useAuth } from '../../hooks/useAuth';
import { formatCurrency } from '../../utils/formatCurrency';
import { useIsNew } from '../../hooks/useLook';
import { StockTmc } from './StockTmc';

const UNITS = ['g', 'kg', 'ml', 'L', 'pcs'];
const EMPTY = { name: '', unit: 'g', stock: '', alertAt: '', cost: '', supplierName: '', supplierPhone: '' };
const input = { padding: '9px 10px', border: '1px solid var(--border, #E5E7EB)', borderRadius: 10, fontSize: 'var(--fs-13-5, 13.5px)', background: '#FFFFFF', minWidth: 0 };
const btn = { padding: '8px 12px', border: '1px solid var(--border, #E5E7EB)', borderRadius: 10, fontSize: 'var(--fs-13, 13px)', fontWeight: 500, background: '#FFFFFF', color: 'var(--muted, #374151)', cursor: 'pointer' };
const cell = { padding: '12px 10px', borderTop: '1px solid var(--border, #E5E7EB)', fontSize: 'var(--fs-13-5, 13.5px)', color: 'var(--text, #1F2937)', verticalAlign: 'middle' };

export function Ingredients() {
  const isNew = useIsNew();
  const { user } = useAuth();
  const [items, setItems] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');

  const [history, setHistory] = useState([]);
  const [days, setDays] = useState(30);
  const loadHistory = (d = days) => ingredientService.history(new Date(Date.now() - d * 864e5).toISOString()).then(setHistory).catch(() => setHistory([]));
  const load = () => {
    loadHistory();
    return ingredientService.getAll().then(setItems).catch(() => setItems([]));
  };
  useEffect(() => {
    load();
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const num = (v) => (v === '' ? 0 : Number(v));

  async function save() {
    setError('');
    const payload = { ...form, stock: num(form.stock), alertAt: num(form.alertAt), cost: num(form.cost) };
    try {
      if (editingId) await ingredientService.update(editingId, payload);
      else await ingredientService.create(payload);
      setForm(EMPTY);
      setEditingId(null);
      load();
      return true;
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save. Please try again.');
    }
  }

  function edit(i) {
    setEditingId(i._id);
    setForm({ name: i.name, unit: i.unit, stock: qtyText(i.stock), alertAt: i.alertAt || '', cost: i.cost || '', supplierName: i.supplierName || '', supplierPhone: i.supplierPhone || '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function received(i) {
    const qty = window.prompt(`${i.name}: how much arrived? (in ${i.unit})`);
    if (!qty || !(Number(qty) > 0)) return;
    const cost = window.prompt(`Price per ${i.unit} (₹)? Leave empty to keep ${i.cost || 0}`);
    await ingredientService.addStock(i._id, Number(qty), cost ? Number(cost) : undefined);
    load();
  }

  async function count(i) {
    const real = window.prompt(`${i.name}: how much is really in the kitchen now? (in ${i.unit})\nApp says ${qtyText(i.stock)} ${i.unit}`);
    if (real === null || real === '' || !(Number(real) >= 0)) return;
    const diff = i.stock - Number(real);
    await ingredientService.update(i._id, { stock: Number(real) });
    if (diff > 0) window.alert(`${qtyText(diff)} ${i.unit} ${i.name} missing ≈ ${formatCurrency(diff * (i.cost || 0))} lost (waste, theft or bigger portions).`);
    load();
  }

  async function waste(i) {
    const qty = window.prompt(`${i.name}: how much was thrown away? (in ${i.unit})`);
    if (!qty || !(Number(qty) > 0)) return;
    const note = window.prompt('Reason? (e.g. spoiled, burnt, dropped)') || '';
    await ingredientService.waste(i._id, Number(qty), note);
    load();
  }

  async function remove(i) {
    if (!window.confirm(`Delete ${i.name}? It is also removed from every recipe.`)) return;
    await ingredientService.remove(i._id);
    load();
  }

  const list = items || [];
  const low = list.filter(isLow);
  const bySupplier = {};
  low.filter((i) => i.supplierPhone).forEach((i) => {
    const k = i.supplierPhone;
    bySupplier[k] = bySupplier[k] || { name: i.supplierName, items: [] };
    bySupplier[k].items.push(i);
  });
  const pickDays = (d) => {
    setDays(d);
    loadHistory(d);
  };

  if (isNew)
    return (
      <StockTmc {...{ items, history, days, form, set, editingId, error, low, bySupplier }} setDays={pickDays} units={UNITS} restaurantName={user?.restaurant?.name} onSave={save} onEdit={edit}
        onCancelEdit={() => { setEditingId(null); setForm(EMPTY); setError(''); }} onReceived={received} onWaste={waste} onCount={count} onRemove={remove} onReload={load} />
    );

  return (
    <div>
      <div style={{ fontFamily: 'var(--font-head, Inter), system-ui, sans-serif', fontWeight: 'var(--head-weight, 800)', fontSize: 32, letterSpacing: '-0.02em', color: 'var(--text, #1F2937)', marginBottom: 4 }}>Ingredients &amp; stock</div>
      <div style={{ fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)', marginBottom: 18 }}>
        Stock goes down by each dish's recipe when the kitchen taps "Start preparing". Track only your costly items.
      </div>

      <StockHistory history={history} days={days} setDays={pickDays} />

      {low.length > 0 && (
        <div style={{ background: 'var(--accent-light, #FEF2F2)', border: '1px solid var(--accent-light, #FEE2E2)', borderRadius: 14, padding: 16, marginBottom: 18 }}>
          <div style={{ fontWeight: 600, color: 'var(--accent-dark, #991B1B)', fontSize: 'var(--fs-14-5, 14.5px)', marginBottom: 10 }}>Low stock · {low.length} items</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
            {low.map((i) => (
              <span key={i._id} style={{ background: '#FFFFFF', border: '1px solid var(--border, #FECACA)', borderRadius: 999, padding: '4px 10px', fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #374151)' }}>
                {i.name} <span style={{ color: i.stock < 0 ? 'var(--accent, #DC2626)' : 'var(--muted, #6B7280)' }}>· {qtyText(i.stock)} {i.unit}</span>
              </span>
            ))}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {Object.entries(bySupplier).map(([phone, s]) => (
              <a key={phone} href={whatsappLink(phone, s.name, s.items, user?.restaurant?.name)} target="_blank" rel="noreferrer" style={{ ...btn, background: '#25D366', color: '#FFFFFF', border: 0, textDecoration: 'none' }}>
                Order from {s.name || phone} on WhatsApp
              </a>
            ))}
          </div>
        </div>
      )}

      <div style={{ background: '#FFFFFF', border: '1px solid var(--border, #E5E7EB)', borderRadius: 16, padding: 16, marginBottom: 18 }}>
        <div style={{ fontWeight: 600, fontSize: 'var(--fs-14, 14px)', color: 'var(--text, #1F2937)', marginBottom: 10 }}>{editingId ? `Edit ${form.name}` : 'Add ingredient'}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
          <input placeholder="Name (e.g. Paneer)" value={form.name} onChange={set('name')} style={input} />
          <select value={form.unit} onChange={set('unit')} style={input}>
            {UNITS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
          <input type="number" min="0" placeholder="In stock now" value={form.stock} onChange={set('stock')} style={input} />
          <input type="number" min="0" placeholder="Alert when below" value={form.alertAt} onChange={set('alertAt')} style={input} />
          <input type="number" min="0" placeholder={`₹ per ${form.unit}`} value={form.cost} onChange={set('cost')} style={input} />
          <input placeholder="Supplier name" value={form.supplierName} onChange={set('supplierName')} style={input} />
          <input placeholder="Supplier WhatsApp no." value={form.supplierPhone} onChange={set('supplierPhone')} style={input} />
        </div>
        {error && <div style={{ color: 'var(--accent-dark, #B91C1C)', fontSize: 'var(--fs-13, 13px)', marginTop: 8 }}>{error}</div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <button onClick={save} disabled={!form.name} style={{ ...btn, background: 'var(--accent, #DC2626)', color: '#FFFFFF', border: 0, opacity: form.name ? 1 : 0.5 }}>
            {editingId ? 'Save' : 'Add'}
          </button>
          {editingId && (
            <button onClick={() => { setEditingId(null); setForm(EMPTY); }} style={btn}>
              Cancel
            </button>
          )}
        </div>
      </div>

      <div style={{ background: '#FFFFFF', border: '1px solid var(--border, #E5E7EB)', borderRadius: 16, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ textAlign: 'left', fontSize: 'var(--fs-11-5, 11.5px)', color: 'var(--muted, #6B7280)', textTransform: 'uppercase', letterSpacing: 0.4 }}>
              {['Ingredient', 'In stock', 'Alert at', 'Cost', 'Supplier', ''].map((h) => (
                <th key={h} style={{ padding: '12px 10px', fontWeight: 600 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items === null && (
              <tr><td style={cell} colSpan={6}>Loading…</td></tr>
            )}
            {items && list.length === 0 && (
              <tr><td style={{ ...cell, color: 'var(--muted, #6B7280)' }} colSpan={6}>No ingredients yet. Add your costly ones: paneer, chicken, oil, milk…</td></tr>
            )}
            {list.map((i) => (
              <tr key={i._id}>
                <td style={{ ...cell, fontWeight: 600 }}>{i.name}</td>
                <td style={{ ...cell, fontWeight: 600, color: isLow(i) ? 'var(--accent-dark, #B91C1C)' : 'var(--green, #15803D)' }}>{qtyText(i.stock)} {i.unit}</td>
                <td style={cell}>{i.alertAt ? `${qtyText(i.alertAt)} ${i.unit}` : '—'}</td>
                <td style={cell}>{i.cost ? `${formatCurrency(i.cost)} / ${i.unit}` : '—'}</td>
                <td style={cell}>{i.supplierName || '—'}{i.supplierPhone ? <div style={{ fontSize: 'var(--fs-12, 12px)', color: 'var(--muted, #6B7280)' }}>{i.supplierPhone}</div> : null}</td>
                <td style={{ ...cell, whiteSpace: 'nowrap' }}>
                  <button onClick={() => received(i)} style={btn}>+ Received</button>{' '}
                  <button onClick={() => waste(i)} style={btn}>Waste</button>{' '}
                  <button onClick={() => count(i)} style={btn}>Count</button>{' '}
                  <button onClick={() => edit(i)} style={btn}>Edit</button>{' '}
                  <button onClick={() => remove(i)} style={{ ...btn, color: 'var(--accent-dark, #B91C1C)' }}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

    </div>
  );
}

const TYPE = { received: ['Received', 'var(--green, #15803D)'], waste: ['Waste', 'var(--accent-dark, #B91C1C)'], count: ['Count', 'var(--muted, #6B7280)'] };

// Purchases, waste and count corrections, with ₹ totals for the chosen period.
function StockHistory({ history, days, setDays }) {
  const money = (l) => Math.abs(l.qty) * (l.cost || 0);
  const sum = (f) => history.filter(f).reduce((s, l) => s + money(l), 0);
  const cards = [
    ['Bought', sum((l) => l.type === 'received'), 'var(--green, #15803D)'],
    ['Wasted', sum((l) => l.type === 'waste'), 'var(--accent-dark, #B91C1C)'],
    ['Missing at count', sum((l) => l.type === 'count' && l.qty < 0), 'var(--accent-dark, #B91C1C)'],
  ];
  return (
    <div style={{ marginBottom: 26 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 700, fontSize: 18, color: 'var(--text, #1F2937)', marginRight: 'auto' }}>Purchase &amp; waste history</div>
        {[7, 30, 90].map((d) => (
          <button key={d} onClick={() => setDays(d)} style={{ ...btn, background: d === days ? 'var(--text, #1F2937)' : '#FFFFFF', color: d === days ? '#FFFFFF' : 'var(--text, #1F2937)' }}>
            Last {d} days
          </button>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, marginBottom: 12 }}>
        {cards.map(([label, value, color]) => (
          <div key={label} style={{ background: '#FFFFFF', border: '1px solid var(--border, #E5E7EB)', borderRadius: 14, padding: 14 }}>
            <div style={{ fontSize: 'var(--fs-12, 12px)', color: 'var(--muted, #6B7280)' }}>{label}</div>
            <div style={{ fontWeight: 700, fontSize: 20, color }}>{formatCurrency(value)}</div>
          </div>
        ))}
      </div>
      <div style={{ background: '#FFFFFF', border: '1px solid var(--border, #E5E7EB)', borderRadius: 16, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ textAlign: 'left', fontSize: 'var(--fs-11-5, 11.5px)', color: 'var(--muted, #6B7280)', textTransform: 'uppercase', letterSpacing: 0.4 }}>
              {['When', 'Type', 'Ingredient', 'Qty', '₹', 'Note', 'By'].map((h) => (
                <th key={h} style={{ padding: '12px 10px', fontWeight: 600 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {history.length === 0 && (
              <tr><td style={{ ...cell, color: 'var(--muted, #6B7280)' }} colSpan={7}>Nothing yet. "+ Received", "Waste" and "Count" show up here.</td></tr>
            )}
            {history.map((l) => (
              <tr key={l._id}>
                <td style={{ ...cell, whiteSpace: 'nowrap' }}>{new Date(l.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</td>
                <td style={{ ...cell, fontWeight: 600, color: TYPE[l.type][1] }}>{TYPE[l.type][0]}</td>
                <td style={cell}>{l.name}</td>
                <td style={cell}>{l.type === 'count' && l.qty > 0 ? '+' : l.type === 'received' ? '+' : '−'}{qtyText(Math.abs(l.qty))} {l.unit}</td>
                <td style={cell}>{formatCurrency(money(l))}</td>
                <td style={{ ...cell, color: 'var(--muted, #6B7280)' }}>{l.note || '—'}</td>
                <td style={{ ...cell, color: 'var(--muted, #6B7280)' }}>{l.by || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
