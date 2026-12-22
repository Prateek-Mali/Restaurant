import { QrOrderingSwitch } from '../../components/admin/QrOrderingSwitch';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import tableService from '../../services/tableService';
import reservationService from '../../services/reservationService';

// Waiter picks a table, then orders through that table's own customer menu —
// same flow and same kitchen alert as a customer scanning the QR.
export function TakeOrder() {
  const navigate = useNavigate();
  const [tables, setTables] = useState(null);
  const [booked, setBooked] = useState({}); // table id → today's next booking

  useEffect(() => {
    tableService.getAllTables().then(setTables);
    reservationService
      .getForDay(new Date().toLocaleDateString('en-CA'))
      .then((list) => {
        const next = {};
        list.filter((r) => r.status === 'booked' && r.table).forEach((r) => (next[r.table._id] = next[r.table._id] || r));
        setBooked(next);
      })
      .catch(() => {});
  }, []);

  return (
    <div style={{ padding: 28, background: '#FAF6F0', minHeight: 'calc(100vh - 60px)', boxSizing: 'border-box' }}>
      <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 22, color: '#2B2420' }}>Take an order</div>
      <div style={{ fontSize: 13, color: '#8C8073', margin: '4px 0 20px' }}>Pick the table you're ordering for.</div>

      <QrOrderingSwitch />

      {!tables ? (
        <div style={{ color: '#8C8073', fontSize: 14 }}>Loading tables…</div>
      ) : tables.length === 0 ? (
        <div style={{ color: '#8C8073', fontSize: 14 }}>No tables yet. The admin adds them under Manage Tables.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 12 }}>
          {tables.map((t) => (
            <button
              key={t._id}
              onClick={() => navigate(`/menu/${t.tableId}`)}
              style={{
                padding: '22px 12px',
                borderRadius: 14,
                border: `1.5px solid ${t.status === 'occupied' ? '#DE5B33' : '#E7DCCC'}`,
                background: '#fff',
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 22, color: '#2B2420' }}>Table {t.tableNumber}{t.area ? ` · ${t.area}` : ''}</div>
              <div style={{ fontSize: 12, fontWeight: 600, marginTop: 4, color: t.status === 'occupied' ? '#C24A26' : '#3F8F5F' }}>
                {t.status === 'occupied' ? 'Occupied' : 'Free'}
              </div>
              {booked[t._id] && (
                <div style={{ fontSize: 11.5, fontWeight: 700, marginTop: 4, color: '#B7791F' }}>
                  Reserved {new Date(booked[t._id].at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · {booked[t._id].name}
                </div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
