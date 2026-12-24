import { useEffect, useState } from 'react';
import reportService from '../../services/reportService';
import { useIsNew } from '../../hooks/useLook';
import { Problem } from '../../components/Problem';
import { ActivityTmc } from './ActivityTmc';

// Staff action log: who cancelled, gave a discount, changed a price or stock, and when.
const KINDS = {
  bill: 'Bills & payments',
  udhaar: 'Udhaar',
  order: 'Cancelled orders',
  blocked: 'Blocked customer orders',
  menu: 'Menu & prices',
  stock: 'Stock',
  expense: 'Expenses',
  table: 'Tables',
  qr: 'QR ordering',
  booking: 'Bookings',
  message: 'Customer messages',
  login: 'Sign-ins',
  account: 'Email & password',
  staff: 'Staff',
};
const card = { background: '#FFFFFF', border: '1px solid var(--border, #E5E7EB)', borderRadius: 16, padding: 20 };
const input = { padding: '8px 10px', border: '1px solid var(--border, #E5E7EB)', borderRadius: 10, fontSize: 'var(--fs-13-5, 13.5px)', background: '#FFFFFF' };

export function Activity() {
  const isNew = useIsNew();
  const [logs, setLogs] = useState(null);
  const [kind, setKind] = useState('');
  const [who, setWho] = useState('');
  const [q, setQ] = useState('');

  const [failed, setFailed] = useState(false);

  function load() {
    setFailed(false);
    reportService.getActivity().then(setLogs).catch(() => setFailed(true));
  }
  useEffect(load, []);

  const people = [...new Set((logs || []).map((l) => l.name).filter(Boolean))];
  const shown = (logs || []).filter(
    (l) => (!kind || l.action.split('.')[0] === kind) && (!who || l.name === who) && (!q || `${l.details} ${l.name}`.toLowerCase().includes(q.toLowerCase()))
  );

  if (failed) return <Problem onRetry={load}>Could not load the activity list. Check the internet and try again.</Problem>;
  if (isNew) return <ActivityTmc {...{ logs, shown, people, kind, setKind, who, setWho, q, setQ }} kinds={KINDS} />;

  return (
    <div>
      <div style={{ fontFamily: 'var(--font-head, Inter), system-ui, sans-serif', fontWeight: 'var(--head-weight, 800)', fontSize: 32, letterSpacing: '-0.02em', color: 'var(--text, #1F2937)', marginBottom: 4 }}>Staff activity</div>
      <div style={{ fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)', marginBottom: 18 }}>Who cancelled an order, gave a discount, marked a bill paid, or changed prices and stock. Newest first, last 300 actions, kept for 8 years.</div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        <select aria-label="Kind of action" value={kind} onChange={(e) => setKind(e.target.value)} style={input}>
          <option value="">All actions</option>
          {Object.entries(KINDS).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </select>
        <select aria-label="Staff member" value={who} onChange={(e) => setWho(e.target.value)} style={input}>
          <option value="">Everyone</option>
          {people.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
        <input aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search (table, dish, bill…)" style={{ ...input, flex: '1 1 200px' }} />
      </div>

      <div style={card}>
        {logs === null && <div style={{ color: 'var(--muted, #6B7280)', fontSize: 'var(--fs-14, 14px)' }}>Loading…</div>}
        {logs && !shown.length && <div style={{ color: 'var(--muted, #6B7280)', fontSize: 'var(--fs-14, 14px)' }}>Nothing yet</div>}
        {shown.map((l) => (
          <div key={l._id} style={{ display: 'flex', gap: 12, padding: '9px 0', borderBottom: '1px solid var(--soft, #F3F4F6)', fontSize: 'var(--fs-13-5, 13.5px)', color: 'var(--text, #1F2937)', flexWrap: 'wrap' }}>
            <span style={{ width: 130, color: 'var(--muted, #6B7280)' }}>{new Date(l.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
            <span style={{ width: 150 }}>
              <b>{l.name || '—'}</b> <span style={{ color: 'var(--muted, #6B7280)', fontSize: 'var(--fs-12, 12px)' }}>{l.role}</span>
            </span>
            <span style={{ flex: 1, minWidth: 220, color: l.action.endsWith('.cancel') ? 'var(--accent-dark, #B91C1C)' : 'var(--text, #1F2937)' }}>{l.details}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
