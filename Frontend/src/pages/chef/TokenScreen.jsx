import { useEffect, useRef, useState } from 'react';
import orderService from '../../services/orderService';
import { playNewOrderChime } from '../../utils/playNotificationSound';
import { useAuth } from '../../hooks/useAuth';
import { useIsNew } from '../../hooks/useLook';
import { useNarrow } from '../../hooks/useNarrow';
import { ServerNote } from '../../components/chef/ServerNote';
import { TokenTile } from '../../components/tmc/Staff';

// Pickup token board for a TV at the counter: takeaway orders being made, and ready ones.
// ponytail: asks the server every 5 s instead of a live socket; plenty for a pickup board.
export function TokenScreen() {
  const [orders, setOrders] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const { user } = useAuth();
  const [offline, setOffline] = useState(false);
  const readySeen = useRef(null);
  const isNew = useIsNew();
  const narrow = useNarrow(); // a phone: one list under the other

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
        setLoaded(true);
        setOffline(false);
      } catch {
        if (!stop) setOffline(true); // keep showing the last list
      }
    }
    load();
    const t = setInterval(load, 5000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, []);

  const note = <div style={{ position: 'fixed', left: 24, right: 24, bottom: 8 }}><ServerNote show={offline} /></div>;
  const ready = orders.filter((o) => o.status === 'ready');
  const making = orders.filter((o) => o.status !== 'ready');

  if (isNew) {
    const ncol = (title, list, ready, empty) => (
      <div style={{ flex: 1, padding: 32 }}>
        <div style={{ fontFamily: 'var(--font-head, inherit)', fontWeight: 700, letterSpacing: '-.01em', fontSize: 44, color: ready ? 'var(--brass, #F2A625)' : '#FFFFFF', marginBottom: 24 }}>{title}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
          {list.map((o) => <TokenTile key={o._id} number={o.token} ready={ready} />)}
          {!list.length && <div style={{ color: 'var(--side-muted, #C9C4B8)', fontSize: 24, lineHeight: 1.4 }}>{loaded ? empty : 'Loading…'}</div>}
        </div>
      </div>
    );
    return (
      <div style={{ minHeight: '100vh', background: 'var(--side-bg, #1B1A17)', display: 'flex', flexDirection: 'column' }}>
        <h1 style={{ margin: 0, padding: narrow ? '20px 32px 0' : '24px 32px', color: '#FFFFFF', fontSize: narrow ? 28 : 40, fontWeight: 700, lineHeight: 1.2, borderBottom: narrow ? 0 : '2px solid var(--side-line, #35332D)', overflowWrap: 'anywhere' }}>{user?.restaurant?.name}</h1>
        <div style={{ flex: 1, display: 'flex', flexDirection: narrow ? 'column' : 'row' }}>
          {ncol('Cooking', making, false, 'No takeaway order is cooking now.')}
          <div style={{ [narrow ? 'height' : 'width']: 2, background: 'var(--side-line, #35332D)' }} />
          {ncol('Ready', ready, true, 'Nothing to collect yet. Your number shows here when your food is ready.')}
        </div>
        {note}
      </div>
    );
  }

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
    <div style={{ minHeight: '100vh', background: 'var(--text, #111111)', display: 'flex', flexDirection: narrow ? 'column' : 'row', fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>
      {col('Cooking', making, '#F5C26B')}
      <div style={{ [narrow ? 'height' : 'width']: 2, background: '#2A2A2A' }} />
      {col('Ready', ready, '#4ADE80')}
      {note}
    </div>
  );
}
