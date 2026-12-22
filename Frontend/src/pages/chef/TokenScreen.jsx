import { useEffect, useRef, useState } from 'react';
import orderService from '../../services/orderService';
import { playNewOrderChime } from '../../utils/playNotificationSound';

// Pickup token board for a TV at the counter: takeaway orders being made, and ready ones.
// ponytail: asks the server every 5 s instead of a live socket; plenty for a pickup board.
export function TokenScreen() {
  const [orders, setOrders] = useState([]);
  const readySeen = useRef(null);

  useEffect(() => {
    let stop = false;
    async function load() {
      try {
        const all = (await orderService.getKitchenOrders()).filter((o) => o.token);
        if (stop) return;
        const ready = all.filter((o) => o.status === 'ready').map((o) => o._id);
        if (readySeen.current && ready.some((id) => !readySeen.current.has(id))) playNewOrderChime();
        readySeen.current = new Set(ready);
        setOrders(all);
      } catch {
        /* keep showing the last list */
      }
    }
    load();
    const t = setInterval(load, 5000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, []);

  const col = (title, list, color) => (
    <div style={{ flex: 1, padding: 32 }}>
      <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 40, color, marginBottom: 24 }}>{title}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
        {list.map((o) => (
          <div key={o._id} style={{ minWidth: 150, padding: '18px 26px', borderRadius: 20, background: color === '#4ADE80' ? '#123321' : 'var(--text, #111111)', color: '#FFFFFF', fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 72, textAlign: 'center' }}>
            {o.token}
          </div>
        ))}
        {!list.length && <div style={{ color: 'var(--muted, #6B7280)', fontSize: 24 }}>—</div>}
      </div>
    </div>
  );

  return (
    <div style={{ minHeight: '100vh', background: 'var(--text, #111111)', display: 'flex', fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>
      {col('Preparing', orders.filter((o) => o.status !== 'ready'), '#F5C26B')}
      <div style={{ width: 2, background: '#2A2A2A' }} />
      {col('Ready to collect', orders.filter((o) => o.status === 'ready'), '#4ADE80')}
    </div>
  );
}
