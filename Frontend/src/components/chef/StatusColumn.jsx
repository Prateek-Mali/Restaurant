import { OrderCard } from './OrderCard';
import { useIsNew } from '../../hooks/useLook';
import { ColumnHeading } from '../tmc/Staff';

export function StatusColumn({ label, color, orders, now, newOrderIds, onAdvance, station, hideHeader, status }) {
  const isNew = useIsNew();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {isNew && !hideHeader && <ColumnHeading status={status} label={label} count={orders.length} />}
      <div style={{ display: hideHeader || isNew ? 'none' : 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ width: 10, height: 10, borderRadius: 999, background: color }} />
        <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 16, color: '#FFFFFF' }}>
          {label}
        </div>
        <div
          style={{
            background: '#1C1C1C',
            color,
            fontSize: 12,
            fontWeight: 800,
            padding: '2px 10px',
            borderRadius: 999,
          }}
        >
          {orders.length}
        </div>
      </div>

      {orders.length === 0 ? (
        <div
          style={{
            border: isNew ? '1.5px dashed var(--border-strong, #C9C4B8)' : '1.5px dashed #333333',
            borderRadius: 14,
            padding: 28,
            textAlign: 'center',
            color: isNew ? 'var(--muted, #66625A)' : '#6B5F52',
            fontSize: 13,
          }}
        >
          No orders
        </div>
      ) : (
        orders.map((order) => (
          <OrderCard
            key={order._id}
            order={order}
            now={now}
            isNew={newOrderIds.has(order._id)}
            onAdvance={onAdvance}
            station={station}
          />
        ))
      )}
    </div>
  );
}
