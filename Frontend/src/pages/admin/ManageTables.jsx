import { useEffect, useState } from 'react';
import tableService from '../../services/tableService';
import { TableCard } from '../../components/admin/TableCard';
import { QRCodeModal } from '../../components/admin/QRCodeModal';
import { PhoneCheckSwitch } from '../../components/admin/QrOrderingSwitch';
import { LocationSetting } from '../../components/admin/LocationSetting';
import { useAuth } from '../../hooks/useAuth';
import { useIsNew } from '../../hooks/useLook';
import { TablesTmc } from './TablesTmc';
import { Problem } from '../../components/Problem';
import { TABLE_TYPES } from '../../components/tmc/Staff';
import { useAction } from '../../hooks/useAction';
import { askBox } from '../../utils/askBox';
import { say } from '../../utils/say';
import { apiMessage } from '../../utils/apiMessage';

const field = { height: 42, padding: '0 12px', border: '1px solid var(--border-strong, #D1D5DB)', borderRadius: 10, fontSize: 'var(--fs-14, 14px)', color: 'var(--text, #1F2937)', background: '#FFFFFF', fontFamily: 'inherit', boxSizing: 'border-box' };

export function ManageTables() {
  const isNew = useIsNew();
  const { user } = useAuth();
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewingTable, setViewingTable] = useState(null);
  const [adding, setAdding] = useState(false);
  const [number, setNumber] = useState('');
  const [area, setArea] = useState('');
  const [seats, setSeats] = useState(4); // table type for the next new table
  const [error, setError] = useState('');

  const [failed, setFailed] = useState(false);
  const { run, problem } = useAction();

  function load() {
    setLoading(true);
    setFailed(false);
    tableService
      .getAllTables()
      .then(setTables)
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }
  useEffect(load, []);

  const nextNumber = tables.length === 0 ? 1 : Math.max(...tables.map((t) => t.tableNumber)) + 1;
  const areas = [...new Set(tables.map((t) => t.area).filter(Boolean))];
  const replace = (updated) => setTables((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));

  async function handleAddTable(e) {
    e.preventDefault();
    setError('');
    setAdding(true);
    try {
      let table = await tableService.createTable(Number(number) || nextNumber, seats);
      if (area.trim())
        table = await tableService.setArea(table._id, area.trim()).catch(() => {
          setError(`Table ${table.tableNumber} was added, but its area was not saved. Set the area again on its card.`);
          return table;
        });
      setTables((prev) => [...prev, table].sort((a, b) => a.tableNumber - b.tableNumber));
      setNumber('');
      say(`Table ${table.tableNumber} added`);
    } catch (err) {
      setError(apiMessage(err, 'Could not add the table. Check the internet and try again.'));
    } finally {
      setAdding(false);
    }
  }

  async function handleArea(table) {
    const typed = await askBox({ title: `Area of Table ${table.tableNumber}`, text: 'For example AC hall or Rooftop. Empty = normal prices.', ok: 'Save', fields: [{ label: 'Area', input: { type: 'text', value: table.area || '' } }] });
    if (!typed) return;
    const [value] = typed;
    run(async () => replace(await tableService.setArea(table._id, value.trim())), 'Could not change the area.', table._id, 'Area saved');
  }

  const handleSeats = (table, n) => run(async () => replace(await tableService.setSeats(table._id, n)), 'Could not change the table type.', table._id, 'Table type saved');

  async function handleDelete(table) {
    if (!(await askBox({ title: `Delete Table ${table.tableNumber}?`, text: 'Its printed QR will stop working.', ok: 'Delete' }))) return;
    run(async () => {
      await tableService.deleteTable(table._id);
      setTables((prev) => prev.filter((t) => t._id !== table._id));
    }, 'Could not delete the table.', table._id, `Table ${table.tableNumber} deleted`);
  }

  const regenerate = (id) => run(async () => replace(await tableService.regenerateQR(id)), 'Could not make a new QR.', id, 'New QR made. Print it and change it on the table.');

  if (failed) return <Problem onRetry={load}>Could not load the tables. Check the internet and try again.</Problem>;

  if (isNew)
    return (
      <>
        {problem}
        <TablesTmc {...{ tables, loading, error, number, setNumber, nextNumber, area, setArea, seats, setSeats, areas, adding }} restaurantName={user?.restaurant?.name} onAdd={handleAddTable} onArea={handleArea} onSeats={handleSeats} onView={setViewingTable} onRegenerate={regenerate} onDelete={handleDelete} />
        {viewingTable && <QRCodeModal table={viewingTable} onClose={() => setViewingTable(null)} />}
      </>
    );

  const occupiedCount = tables.filter((t) => t.status === 'occupied').length;

  return (
    <div>
      {problem}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: 26, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontFamily: 'var(--font-head, Inter), system-ui, sans-serif', fontWeight: 'var(--head-weight, 800)', fontSize: 32, letterSpacing: '-0.02em', color: 'var(--text, #1F2937)' }}>Tables</div>
          <div style={{ fontSize: 'var(--fs-15, 15px)', color: 'var(--muted, #4B5563)', marginTop: 4 }}>
            Print a QR standee for every table · {tables.length} tables, {occupiedCount} in use
          </div>
        </div>
        <form onSubmit={handleAddTable} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input aria-label="Table number" type="number" min="1" placeholder={`Table # (${nextNumber})`} value={number} onChange={(e) => setNumber(e.target.value)} style={{ ...field, width: 130 }} />
          <input aria-label="Area" list="table-areas" placeholder="Area (optional)" value={area} onChange={(e) => setArea(e.target.value)} style={{ ...field, width: 160 }} />
          <datalist id="table-areas">
            {areas.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
          <select aria-label="Kind of table" value={seats} onChange={(e) => setSeats(Number(e.target.value))} style={{ ...field, width: 160 }}>
            {TABLE_TYPES.map(([n, name]) => <option key={n} value={n}>{name}</option>)}
          </select>
          <button disabled={adding} style={{ ...field, border: 0, background: adding ? 'var(--border, #E5E7EB)' : 'var(--accent, #DC2626)', color: adding ? 'var(--muted, #6B7280)' : '#FFFFFF', fontWeight: 500, padding: '0 18px', cursor: adding ? 'default' : 'pointer' }}>
            {adding ? 'Adding…' : '+ Add'}
          </button>
        </form>
      </div>

      {error && <div style={{ background: 'var(--accent-light, #FEF2F2)', color: 'var(--accent-dark, #991B1B)', borderRadius: 10, padding: '10px 14px', marginBottom: 16, fontSize: 'var(--fs-14, 14px)' }}>{error}</div>}

      <LocationSetting />
      <PhoneCheckSwitch />

      {loading ? (
        <div style={{ color: 'var(--muted, #6B7280)', fontSize: 'var(--fs-14, 14px)' }}>Loading tables…</div>
      ) : tables.length === 0 ? (
        <div style={{ background: '#FFFFFF', border: '1px dashed var(--border-strong, #D1D5DB)', borderRadius: 14, padding: 32, textAlign: 'center', color: 'var(--muted, #6B7280)' }}>No tables yet. Add your first table above.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 20 }}>
          {tables.map((t) => (
            <TableCard key={t._id} table={t} restaurantName={user?.restaurant?.name} onView={setViewingTable} onRegenerate={regenerate} onArea={handleArea} onDelete={handleDelete} />
          ))}
        </div>
      )}

      {viewingTable && <QRCodeModal table={viewingTable} onClose={() => setViewingTable(null)} />}
    </div>
  );
}
