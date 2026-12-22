import { useEffect, useState } from 'react';
import tableService from '../../services/tableService';
import { TableCard } from '../../components/admin/TableCard';
import { QRCodeModal } from '../../components/admin/QRCodeModal';
import { LocationSetting } from '../../components/admin/LocationSetting';

export function ManageTables() {
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewingTable, setViewingTable] = useState(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    loadTables();
  }, []);

  function loadTables() {
    setLoading(true);
    return tableService
      .getAllTables()
      .then(setTables)
      .finally(() => setLoading(false));
  }

  async function handleAddTable() {
    setAdding(true);
    try {
      const nextNumber = tables.length === 0 ? 1 : Math.max(...tables.map((t) => t.tableNumber)) + 1;
      const table = await tableService.createTable(nextNumber);
      setTables((prev) => [...prev, table].sort((a, b) => a.tableNumber - b.tableNumber));
    } finally {
      setAdding(false);
    }
  }

  async function handleRegenerate(id) {
    const updated = await tableService.regenerateQR(id);
    setTables((prev) => prev.map((t) => (t._id === id ? updated : t)));
  }

  async function handleArea(table) {
    const area = window.prompt('Area for this table, e.g. AC hall or Rooftop (empty = normal prices)', table.area || '');
    if (area === null) return;
    const updated = await tableService.setArea(table._id, area.trim());
    setTables((prev) => prev.map((t) => (t._id === table._id ? updated : t)));
  }

  async function handleDelete(id) {
    await tableService.deleteTable(id);
    setTables((prev) => prev.filter((t) => t._id !== id));
  }

  const occupiedCount = tables.filter((t) => t.status === 'occupied').length;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <div style={{ fontFamily: 'Inter, system-ui, sans-serif', fontWeight: 800, fontSize: 32, letterSpacing: '-0.02em', color: '#111111' }}>Tables</div>
          <div style={{ fontSize: 13, color: '#6B7280', marginTop: 4 }}>
            {tables.length} tables · {occupiedCount} occupied
          </div>
        </div>
        <div
          onClick={adding ? undefined : handleAddTable}
          style={{ padding: '11px 18px', background: adding ? '#E5E7EB' : '#DC2626', color: adding ? '#6B7280' : '#fff', borderRadius: 12, fontWeight: 700, fontSize: 13.5, cursor: adding ? 'default' : 'pointer' }}
        >
          {adding ? 'Adding…' : '+ Add table'}
        </div>
      </div>

      <LocationSetting />

      {loading ? (
        <div style={{ color: '#6B7280', fontSize: 14 }}>Loading tables…</div>
      ) : (
        <div style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: 16, overflow: 'hidden' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.4fr 2fr', padding: '12px 20px', background: '#F3F4F6', fontSize: 12, fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: 0.3 }}>
            <div>Table</div>
            <div>Status</div>
            <div>QR code</div>
            <div>Actions</div>
          </div>
          {tables.map((t) => (
            <TableCard key={t._id} table={t} onView={setViewingTable} onRegenerate={handleRegenerate} onArea={handleArea} onDelete={handleDelete} />
          ))}
        </div>
      )}

      {viewingTable && <QRCodeModal table={viewingTable} onClose={() => setViewingTable(null)} />}
    </div>
  );
}
